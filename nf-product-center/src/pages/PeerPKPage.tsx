// src/pages/PeerPKPage.tsx
import { useEffect, useState, useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import {
  getFundBasic, getFundNav, getFundPortfolio, getFundDiv, getFundManagers,
  getFundFee, getStockNames, getFundShare,
} from '../services/tushare'
import type { FundFeeItem } from '../services/tushare'
import { calcYtdAnn, calcYtdMaxDrawdown, calcSharpe, calcInceptionAnn } from '../utils/navCalc'
import { sendAnalysisMessage } from '../services/claude'
import PKColumn from '../components/peer/PKColumn'
import type { FundBasic, FundNav, FundPortfolio, FundDiv } from '../types'
import type { PoolFundExtra } from '../types/peer'

const COLORS = ['#1677ff', '#e8a020', '#f04040', '#12b76a']
const LINE_WIDTHS = [2.5, 1.5, 1.5, 1.5]

type TimeRange = '1m' | '3m' | '1y' | 'ytd' | 'inception'

function getStartDate(range: TimeRange, foundDate?: string): string {
  const now = new Date()
  switch (range) {
    case '1m': { const d = new Date(now); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 10).replace(/-/g, '') }
    case '3m': { const d = new Date(now); d.setMonth(d.getMonth() - 3); return d.toISOString().slice(0, 10).replace(/-/g, '') }
    case '1y': { const d = new Date(now); d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10).replace(/-/g, '') }
    case 'ytd': return `${now.getFullYear()}0101`
    case 'inception': return foundDate ?? '20000101'
  }
}

function toChartData(navList: FundNav[], startDate: string): { date: string; value: number }[] {
  const filtered = navList
    .filter((n) => n.nav_date >= startDate)
    .sort((a, b) => a.nav_date.localeCompare(b.nav_date))
  if (!filtered.length) return []
  const base = filtered[0].adj_nav ?? filtered[0].unit_nav
  return filtered.map((n) => ({
    date: n.nav_date.slice(4),
    value: base > 0 ? Math.round(((n.adj_nav ?? n.unit_nav) / base - 1) * 10000) / 100 : 0,
  }))
}

function mergeChartData(
  navLists: FundNav[][],
  codes: string[],
  startDate: string
): Record<string, number | string | null>[] {
  const allDates = new Set<string>()
  const chartSeries = navLists.map((list) => {
    const data = toChartData(list, startDate)
    data.forEach((d) => allDates.add(d.date))
    return new Map(data.map((d) => [d.date, d.value]))
  })
  return Array.from(allDates)
    .sort()
    .map((date) => {
      const point: Record<string, number | string | null> = { date }
      codes.forEach((code, i) => {
        point[code] = chartSeries[i].get(date) ?? null
      })
      return point
    })
}

function buildPKPrompt(
  funds: (FundBasic | null)[],
  extras: PoolFundExtra[],
  codes: string[],
): string {
  const fmtPct = (v: number | null) => v != null ? `${v > 0 ? '+' : ''}${v.toFixed(2)}%` : '-'
  const fmtNum = (v: number | null) => v != null ? v.toFixed(2) : '-'

  const southernFunds = funds.filter((f) => f?.management?.includes('南方基金'))
  const hasSouthern = southernFunds.length > 0

  let prompt = `以下${codes.length}只基金正在进行PK对比：\n\n`
  funds.forEach((f, i) => {
    if (!f) return
    const e = extras[i]
    const isSouthern = f.management?.includes('南方基金')
    prompt += `【${isSouthern ? '★南方基金 ' : ''}${f.name}】\n`
    prompt += `  今年以来年化：${fmtPct(e?.ytd_ann)}，最大回撤：${e?.ytd_max_drawdown != null ? e.ytd_max_drawdown.toFixed(2) + '%' : '-'}，夏普比率：${fmtNum((e as { sharpe?: number | null })?.sharpe ?? null)}\n`
    prompt += `  管理费：${f.m_fee != null ? f.m_fee.toFixed(2) + '%' : '-'}，成立日期：${f.found_date ?? '-'}\n\n`
  })

  if (hasSouthern) {
    prompt += '请以南方基金产品为主视角，用150字以内专业分析各产品的业绩、风险和费率优劣势，给出客观结论。'
  } else {
    prompt += '请用150字以内对以上产品进行专业对比分析，指出各产品的优劣势。'
  }
  return prompt
}

export default function PeerPKPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const codes = (searchParams.get('codes') ?? '').split(',').filter(Boolean).slice(0, 4)

  const [funds, setFunds] = useState<(FundBasic | null)[]>(codes.map(() => null))
  // 全量净值（成立以来），用于计算夏普和成立以来收益
  const [allNavLists, setAllNavLists] = useState<(FundNav[] | null)[]>(codes.map(() => null))
  const [sharesList, setSharesList] = useState<({ fd_share: number; unit_nav: number } | null)[]>(codes.map(() => null))
  const [portfolios, setPortfolios] = useState<(FundPortfolio[] | null)[]>(codes.map(() => null))
  const [divsList, setDivsList] = useState<(FundDiv[] | null)[]>(codes.map(() => null))
  const [feesList, setFeesList] = useState<(FundFeeItem[] | null)[]>(codes.map(() => null))
  const [stockNames, setStockNames] = useState<Record<string, string>>({})
  const [timeRange, setTimeRange] = useState<TimeRange>('ytd')
  const [aiText, setAiText] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  const colWidth = codes.length <= 2
    ? Math.floor((375 - 48) / Math.max(codes.length, 1))
    : 220

  useEffect(() => {
    if (!codes.length) return
    codes.forEach((code, i) => {
      getFundBasic(code).then((f) => {
        setFunds((prev) => { const next = [...prev]; next[i] = f; return next })
      })
      // 拉全量净值（不传 start_date）
      getFundNav(code).then((navs) => {
        setAllNavLists((prev) => { const next = [...prev]; next[i] = navs; return next })
      })
      // 拉最新份额用于计算规模
      getFundShare(code).then((shares) => {
        const latestShare = shares.sort((a, b) => b.trade_date.localeCompare(a.trade_date))[0]
        if (latestShare) {
          setSharesList((prev) => { const next = [...prev]; next[i] = { fd_share: latestShare.fd_share, unit_nav: 0 }; return next })
        }
      })
      getFundPortfolio(code).then((p) => {
        setPortfolios((prev) => { const next = [...prev]; next[i] = p; return next })
        // 拿到持仓后批量查股票名称
        const symbols = p.map((h) => h.symbol)
        if (symbols.length) {
          getStockNames(symbols).then((names) => {
            setStockNames((prev) => ({ ...prev, ...names }))
          })
        }
      })
      getFundDiv(code).then((d) => {
        setDivsList((prev) => { const next = [...prev]; next[i] = d; return next })
      })
      getFundFee(code).then((f) => {
        setFeesList((prev) => { const next = [...prev]; next[i] = f; return next })
      })
      getFundManagers(code).then(() => {}) // 暂不展示，预留
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // extras：基于全量净值计算，含夏普、成立以来
  const extras: (PoolFundExtra & { sharpe: number | null; inceptionAnn: number | null })[] = useMemo(() => {
    return codes.map((code, i) => {
      const navList = allNavLists[i] ?? []
      const sorted = [...navList].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
      const latestNav = sorted[0]?.unit_nav ?? null
      const fdShare = sharesList[i]?.fd_share ?? null
      const total_netasset = fdShare != null && latestNav != null ? fdShare * latestNav : null
      return {
        ts_code: code,
        total_netasset,
        fd_share: fdShare,
        ytd_ann: calcYtdAnn(navList),
        ytd_max_drawdown: calcYtdMaxDrawdown(navList),
        nav_date: sorted[0]?.nav_date ?? null,
        manager: null,
        sharpe: calcSharpe(navList),
        inceptionAnn: calcInceptionAnn(navList),
      }
    })
  }, [allNavLists, sharesList]) // eslint-disable-line react-hooks/exhaustive-deps

  // 图表数据：inception 时用各产品自己的 found_date 取最早的
  const chartData = useMemo(() => {
    const loadedNavs = allNavLists.filter((n): n is FundNav[] => n !== null)
    const loadedCodes = codes.filter((_, i) => allNavLists[i] !== null)
    if (!loadedNavs.length) return []
    let startDate: string
    if (timeRange === 'inception') {
      const dates = funds.map((f) => f?.found_date).filter(Boolean) as string[]
      startDate = dates.length ? dates.reduce((a, b) => a < b ? a : b) : '20000101'
    } else {
      startDate = getStartDate(timeRange)
    }
    return mergeChartData(loadedNavs, loadedCodes, startDate)
  }, [allNavLists, timeRange, funds]) // eslint-disable-line react-hooks/exhaustive-deps

  // AI 分析：extras 和 funds 都加载后自动触发
  useEffect(() => {
    const allFundsLoaded = funds.every((f) => f !== null)
    const allNavLoaded = allNavLists.every((n) => n !== null)
    if (!allFundsLoaded || !allNavLoaded || aiText || aiLoading) return
    setAiLoading(true)
    const prompt = buildPKPrompt(funds, extras, codes)
    sendAnalysisMessage(prompt)
      .then((text) => { setAiText(text) })
      .catch(() => { setAiError('AI 分析生成失败') })
      .finally(() => { setAiLoading(false) })
  }, [funds, allNavLists]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!codes.length) {
    return (
      <div style={styles.empty}>
        <div>未选择产品</div>
        <button style={styles.backBtn} onClick={() => navigate(-1)}>返回</button>
      </div>
    )
  }

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <button style={styles.backArrow} onClick={() => navigate(-1)}>‹</button>
        <span style={styles.headerTitle}>产品 PK（{codes.length}只）</span>
      </div>

      {/* 业绩走势（全宽图表） */}
      <div style={styles.chartSection}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionBar} />业绩走势
        </div>
        <div style={styles.timeRangeRow}>
          {(['ytd', '1m', '3m', '1y', 'inception'] as TimeRange[]).map((r) => (
            <button
              key={r}
              style={{ ...styles.rangeBtn, ...(timeRange === r ? styles.rangeBtnActive : {}) }}
              onClick={() => setTimeRange(r)}
            >
              {r === 'ytd' ? '今年' : r === '1m' ? '近1月' : r === '3m' ? '近3月' : r === '1y' ? '近1年' : '成立以来'}
            </button>
          ))}
        </div>
        {chartData.length === 0 ? (
          <div style={styles.chartLoading}>加载中...</div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#8898aa' }} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 10, fill: '#8898aa' }} tickLine={false} tickFormatter={(v) => `${v}%`} />
              <Tooltip
                formatter={(value: number, dataKey: string) => {
                  const idx = codes.indexOf(dataKey)
                  const name = (idx >= 0 ? funds[idx]?.name : null) ?? dataKey
                  return [`${value?.toFixed(2)}%`, name]
                }}
                labelStyle={{ fontSize: 11 }}
                contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e8f0fe' }}
              />
              {codes.map((code, i) => (
                allNavLists[i] && (
                  <Line key={code} type="monotone" dataKey={code} stroke={COLORS[i]} strokeWidth={LINE_WIDTHS[i]} dot={false} connectNulls />
                )
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
        <div style={styles.legend}>
          {codes.map((code, i) => (
            <div key={code} style={styles.legendItem}>
              <span style={{ ...styles.legendDot, background: COLORS[i] }} />
              <span style={styles.legendLabel}>{funds[i]?.name?.slice(0, 6) ?? code}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 横滑列布局：基本信息 / 风险控制 / 持仓 / 费率 / 分红 */}
      <div style={styles.colsWrap}>
        <div style={{ display: 'flex', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          {codes.map((code, i) => {
            const fund = funds[i]
            if (!fund) {
              return (
                <div key={code} style={{ width: colWidth, minWidth: colWidth, padding: 12, color: '#b0bec5', fontSize: 12 }}>
                  加载中...
                </div>
              )
            }
            const isSouthern = fund.management?.includes('南方基金') ?? false
            return (
              <PKColumn
                key={code}
                fund={fund}
                extra={extras[i]}
                sharpe={extras[i]?.sharpe ?? null}
                portfolio={portfolios[i]}
                divs={divsList[i]}
                fees={feesList[i]}
                stockNames={stockNames}
                isSouthern={isSouthern}
                colWidth={colWidth}
              />
            )
          })}
        </div>
      </div>

      {/* AI 分析 */}
      <div style={styles.chartSection}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionBar} />
          <span>AI 智能分析</span>
          {funds.some((f) => f?.management?.includes('南方基金')) && (
            <span style={styles.southernHint}>以南方产品为主视角</span>
          )}
        </div>
        {aiLoading && (
          <div style={styles.aiLoading}>
            <span style={styles.aiDot} />AI 分析生成中...
          </div>
        )}
        {aiError && <div style={styles.aiError}>{aiError}</div>}
        {aiText && <div style={styles.aiResult}>{aiText}</div>}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 24 },
  empty: { color: '#8898aa', textAlign: 'center', padding: 32, fontSize: 14 },
  backBtn: { marginTop: 12, padding: '6px 20px', background: '#f0f6ff', border: '1px solid #c8dbff', borderRadius: 16, color: '#1677ff', fontSize: 13, cursor: 'pointer' },
  header: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    margin: '-12px -16px 0', padding: '12px 16px',
  },
  backArrow: { background: 'none', border: 'none', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, padding: '0 4px' },
  headerTitle: { fontSize: 15, fontWeight: 700, color: '#fff' },
  chartSection: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    padding: '12px 14px',
  },
  sectionTitle: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 },
  sectionBar: { display: 'inline-block', width: 3, height: 13, background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2 },
  southernHint: { fontSize: 11, color: '#1677ff', background: '#e8f4ff', padding: '2px 7px', borderRadius: 10 },
  timeRangeRow: { display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' as const },
  rangeBtn: { padding: '3px 10px', fontSize: 11, border: '1px solid #c8dbff', borderRadius: 12, background: '#f0f6ff', color: '#1677ff', cursor: 'pointer' },
  rangeBtnActive: { background: '#1677ff', color: '#fff', border: '1px solid #1677ff' },
  chartLoading: { height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8898aa', fontSize: 13 },
  legend: { display: 'flex', gap: 12, flexWrap: 'wrap' as const, marginTop: 6 },
  legendItem: { display: 'flex', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0, display: 'inline-block' },
  legendLabel: { fontSize: 11, color: '#8898aa' },
  // 横滑列
  colsWrap: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    overflow: 'hidden',
  },
  // AI 分析
  aiLoading: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', color: '#8898aa', fontSize: 13 },
  aiDot: { width: 8, height: 8, borderRadius: '50%', background: '#1677ff', display: 'inline-block' },
  aiError: { padding: '8px 0', fontSize: 13, color: '#f04040' },
  aiResult: { fontSize: 13, color: '#0d1f3c', lineHeight: 1.7, whiteSpace: 'pre-wrap' as const, paddingTop: 4 },
}
