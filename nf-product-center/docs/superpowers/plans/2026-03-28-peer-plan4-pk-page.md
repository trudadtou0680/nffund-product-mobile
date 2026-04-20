# 同业模块 Plan 4：产品 PK 页 Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现产品 PK 页（PeerPKPage），支持最多4只基金的横滑对比，包含基本信息、业绩走势图、风险控制、持仓情况、费率信息、分红信息六个模块。

**Architecture:** 从 URL query `?codes=` 读取产品代码列表；图表模块（业绩走势、风险控制）全宽展示多产品叠加图；文字对比模块（基本信息、持仓、费率、分红）用横滑列布局，列宽随产品数自适应；PKColumn 组件负责单产品列的文字内容；所有数据按需异步加载。

**Tech Stack:** React 18, TypeScript, Recharts, Zustand (PeerSlice), React Router v6，所有样式为 inline CSSProperties

**前置条件：** Plan 1 + Plan 2 + Plan 3 已完成

**Spec:** `docs/superpowers/specs/2026-03-28-peer-module-design.md`

---

## 文件改动一览

| 操作 | 文件 | 职责 |
|------|------|------|
| 修改 | `src/pages/PeerPKPage.tsx` | 完整实现（替换占位） |
| 新建 | `src/components/peer/PKColumn.tsx` | PK 页单产品列（基本信息/持仓/费率/分红） |

---

## Chunk 1: PKColumn 单产品列组件

### Task 1: 新建 `src/components/peer/PKColumn.tsx`

**Files:**
- Create: `src/components/peer/PKColumn.tsx`

- [ ] **Step 1: 创建 PKColumn 组件**

```tsx
// src/components/peer/PKColumn.tsx
import type { FundBasic, FundPortfolio, FundDiv } from '../../types'
import type { PoolFundExtra } from '../../types/peer'

interface Props {
  fund: FundBasic
  extra: PoolFundExtra | undefined
  portfolio: FundPortfolio[] | null    // null = 加载中
  divs: FundDiv[] | null              // null = 加载中
  isSouthern: boolean
  colWidth: number
}

function fmtScale(val: number | null | undefined): string {
  if (val == null) return '-'
  if (val >= 10000) return (val / 10000).toFixed(2) + '亿'
  return val.toFixed(0) + '万'
}

function fmtDate(val: string | null | undefined): string {
  if (!val || val.length < 8) return '-'
  return `${val.slice(0, 4)}/${val.slice(4, 6)}/${val.slice(6, 8)}`
}

/** 取最新一期持仓 */
function getLatestPortfolio(portfolio: FundPortfolio[]): { items: FundPortfolio[]; date: string } {
  if (!portfolio.length) return { items: [], date: '' }
  const latest = portfolio.reduce((a, b) => a.end_date > b.end_date ? a : b).end_date
  const items = portfolio.filter((p) => p.end_date === latest).slice(0, 10)
  const date = `${latest.slice(0, 4)}Q${Math.ceil(Number(latest.slice(4, 6)) / 3)}`
  return { items, date }
}

export default function PKColumn({ fund, extra, portfolio, divs, isSouthern, colWidth }: Props) {
  const { items: portfolioItems, date: portfolioDate } = portfolio
    ? getLatestPortfolio(portfolio)
    : { items: [], date: '' }

  // 近3年分红（取最新6条）
  const recentDivs = divs
    ? [...divs].sort((a, b) => b.ex_date?.localeCompare(a.ex_date ?? '') ?? 0).slice(0, 6)
    : []

  const headerBg = isSouthern
    ? 'linear-gradient(135deg, #1677ff, #0ea5e9)'
    : '#f8fbff'
  const headerColor = isSouthern ? '#fff' : '#0d1f3c'

  return (
    <div style={{ width: colWidth, minWidth: colWidth, flexShrink: 0 }}>
      {/* ① 基本信息 */}
      <div style={{ ...styles.section, background: headerBg }}>
        <div style={{ ...styles.fundName, color: headerColor }}>{fund.name}</div>
        <div style={{ ...styles.metaRow, color: isSouthern ? 'rgba(255,255,255,0.8)' : '#8898aa' }}>
          {fund.management}
        </div>
        <div style={{ ...styles.metaRow, color: isSouthern ? 'rgba(255,255,255,0.8)' : '#8898aa' }}>
          托管：{fund.custodian || '-'}
        </div>
        <div style={{ ...styles.dataGrid }}>
          <DataItem
            label="规模" value={fmtScale(extra?.total_netasset)}
            light={isSouthern}
          />
          <DataItem
            label="份额(亿份)"
            value={extra?.fd_share != null ? (extra.fd_share / 10000).toFixed(2) : '-'}
            light={isSouthern}
          />
          <DataItem label="成立日期" value={fmtDate(fund.found_date)} light={isSouthern} />
          <DataItem label="基金类型" value={fund.fund_type || '-'} light={isSouthern} />
        </div>
      </div>

      {/* ④ 持仓情况 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>
          持仓前十{portfolioDate ? `（${portfolioDate}）` : ''}
        </div>
        {portfolio === null ? (
          <div style={styles.tip}>加载中...</div>
        ) : portfolioItems.length === 0 ? (
          <div style={styles.tip}>暂无持仓数据</div>
        ) : (
          portfolioItems.map((p, i) => (
            <div key={p.symbol} style={styles.holdingRow}>
              <span style={styles.holdingRank}>{i + 1}</span>
              <span style={styles.holdingSymbol}>{p.symbol}</span>
              <span style={styles.holdingRatio}>
                {p.stk_mkv_ratio != null ? `${p.stk_mkv_ratio.toFixed(1)}%` : '-'}
              </span>
            </div>
          ))
        )}
      </div>

      {/* ⑤ 费率信息 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>费率信息</div>
        <FeeRow label="管理费率" value={fund.m_fee != null ? `${fund.m_fee.toFixed(2)}%` : '-'} />
        <FeeRow label="托管费率" value={fund.c_fee != null ? `${fund.c_fee.toFixed(2)}%` : '-'} />
      </div>

      {/* ⑥ 分红信息 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>近期分红</div>
        {divs === null ? (
          <div style={styles.tip}>加载中...</div>
        ) : recentDivs.length === 0 ? (
          <div style={styles.tip}>暂无分红记录</div>
        ) : (
          recentDivs.map((d) => (
            <div key={d.ex_date || d.ann_date} style={styles.divRow}>
              <span style={styles.divDate}>{fmtDate(d.ex_date)}</span>
              <span style={styles.divAmount}>
                {d.div_cash != null ? `¥${d.div_cash.toFixed(4)}/份` : '-'}
              </span>
            </div>
          ))
        )}
      </div>

      {/* ⑦ 获奖信息（占位） */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>获奖信息</div>
        <div style={styles.tip}>暂无获奖数据（数据源待接入）</div>
      </div>
    </div>
  )
}

function DataItem({ label, value, light }: { label: string; value: string; light: boolean }) {
  return (
    <div style={styles.dataItem}>
      <div style={{ ...styles.dataLabel, color: light ? 'rgba(255,255,255,0.7)' : '#8898aa' }}>
        {label}
      </div>
      <div style={{ ...styles.dataValue, color: light ? '#fff' : '#0d1f3c' }}>
        {value}
      </div>
    </div>
  )
}

function FeeRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={styles.feeRow}>
      <span style={styles.feeLabel}>{label}</span>
      <span style={styles.feeValue}>{value}</span>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  section: {
    padding: '12px 10px',
    borderBottom: '6px solid #f0f6ff',
  },
  fundName: {
    fontSize: 13, fontWeight: 700, lineHeight: 1.4,
    marginBottom: 4, wordBreak: 'break-all' as const,
  },
  metaRow: { fontSize: 11, marginBottom: 2 },
  dataGrid: {
    display: 'grid', gridTemplateColumns: '1fr 1fr',
    gap: 6, marginTop: 8,
  },
  dataItem: {},
  dataLabel: { fontSize: 10, marginBottom: 2 },
  dataValue: { fontSize: 12, fontWeight: 600, fontFamily: "'DM Mono', monospace" },
  sectionLabel: { fontSize: 12, fontWeight: 700, color: '#0d1f3c', marginBottom: 6 },
  tip: { fontSize: 12, color: '#b0bec5', padding: '4px 0' },
  holdingRow: {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '4px 0', borderBottom: '1px solid #f0f6ff', fontSize: 11,
  },
  holdingRank: { color: '#8898aa', width: 14, textAlign: 'center' as const, flexShrink: 0 },
  holdingSymbol: { flex: 1, color: '#0d1f3c', fontFamily: "'DM Mono', monospace" },
  holdingRatio: { color: '#1677ff', flexShrink: 0 },
  feeRow: {
    display: 'flex', justifyContent: 'space-between',
    padding: '4px 0', fontSize: 12, borderBottom: '1px solid #f0f6ff',
  },
  feeLabel: { color: '#8898aa' },
  feeValue: { color: '#0d1f3c', fontFamily: "'DM Mono', monospace" },
  divRow: {
    display: 'flex', justifyContent: 'space-between',
    padding: '4px 0', fontSize: 12, borderBottom: '1px solid #f0f6ff',
  },
  divDate: { color: '#8898aa' },
  divAmount: { color: '#0d1f3c', fontFamily: "'DM Mono', monospace" },
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

## Chunk 2: PeerPKPage 完整实现

### Task 2: 完整实现 `src/pages/PeerPKPage.tsx`

**Files:**
- Modify: `src/pages/PeerPKPage.tsx`

- [ ] **Step 1: 完整替换文件内容**

```tsx
// src/pages/PeerPKPage.tsx
import { useEffect, useState, useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts'
import { getFundBasic, getFundNav, getFundPortfolio, getFundDiv } from '../services/tushare'
import { calcYtdAnn, calcYtdMaxDrawdown } from '../utils/navCalc'
import PKColumn from '../components/peer/PKColumn'
import type { FundBasic, FundNav, FundPortfolio, FundDiv } from '../types'
import type { PoolFundExtra } from '../types/peer'

const COLORS = ['#1677ff', '#e8a020', '#f04040', '#12b76a']
const LINE_WIDTHS = [2.5, 1.5, 1.5, 1.5]   // 南方产品线加粗（按顺序）

type TimeRange = '1m' | '3m' | '1y' | 'ytd'

function getStartDate(range: TimeRange): string {
  const now = new Date()
  switch (range) {
    case '1m': {
      const d = new Date(now); d.setMonth(d.getMonth() - 1)
      return d.toISOString().slice(0, 10).replace(/-/g, '')
    }
    case '3m': {
      const d = new Date(now); d.setMonth(d.getMonth() - 3)
      return d.toISOString().slice(0, 10).replace(/-/g, '')
    }
    case '1y': {
      const d = new Date(now); d.setFullYear(d.getFullYear() - 1)
      return d.toISOString().slice(0, 10).replace(/-/g, '')
    }
    case 'ytd':
      return `${now.getFullYear()}0101`
  }
}

/** 将 nav 列表转为折线图数据（以第一个净值为基准 = 100） */
function toChartData(navList: FundNav[], startDate: string): { date: string; value: number }[] {
  const filtered = navList
    .filter((n) => n.nav_date >= startDate)
    .sort((a, b) => a.nav_date.localeCompare(b.nav_date))
  if (!filtered.length) return []
  const base = filtered[0].adj_nav ?? filtered[0].unit_nav
  return filtered.map((n) => ({
    date: n.nav_date.slice(4),  // MM-DD
    value: base > 0 ? Math.round(((n.adj_nav ?? n.unit_nav) / base - 1) * 10000) / 100 : 0,
  }))
}

/** 合并多只基金的折线数据（按日期对齐） */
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
      const point: Record<string, number | string> = { date }
      codes.forEach((code, i) => {
        point[code] = chartSeries[i].get(date) ?? null
      })
      return point
    })
}

export default function PeerPKPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const codes = (searchParams.get('codes') ?? '').split(',').filter(Boolean).slice(0, 4)

  const [funds, setFunds] = useState<(FundBasic | null)[]>(codes.map(() => null))
  const [navLists, setNavLists] = useState<(FundNav[] | null)[]>(codes.map(() => null))
  const [portfolios, setPortfolios] = useState<(FundPortfolio[] | null)[]>(codes.map(() => null))
  const [divsList, setDivsList] = useState<(FundDiv[] | null)[]>(codes.map(() => null))
  const [timeRange, setTimeRange] = useState<TimeRange>('ytd')

  // 列宽：1-2只填满，3-4只固定220px横滑
  const colWidth = codes.length <= 2
    ? Math.floor((375 - 48) / codes.length)   // 48 = 两侧 padding
    : 220

  useEffect(() => {
    if (!codes.length) return
    // 并发加载所有产品数据
    codes.forEach((code, i) => {
      getFundBasic(code).then((f) => {
        setFunds((prev) => { const next = [...prev]; next[i] = f; return next })
      })
      getFundNav(code, getStartDate('1y')).then((navs) => {
        setNavLists((prev) => { const next = [...prev]; next[i] = navs; return next })
      })
      getFundPortfolio(code).then((p) => {
        setPortfolios((prev) => { const next = [...prev]; next[i] = p; return next })
      })
      getFundDiv(code).then((d) => {
        setDivsList((prev) => { const next = [...prev]; next[i] = d; return next })
      })
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 业绩走势图数据
  const chartData = useMemo(() => {
    const loadedNavs = navLists.filter((n): n is FundNav[] => n !== null)
    const loadedCodes = codes.filter((_, i) => navLists[i] !== null)
    if (!loadedNavs.length) return []
    return mergeChartData(loadedNavs, loadedCodes, getStartDate(timeRange))
  }, [navLists, timeRange]) // eslint-disable-line react-hooks/exhaustive-deps

  // 最大回撤图数据
  const drawdownData = useMemo(() => {
    return codes.map((code, i) => {
      const navList = navLists[i]
      if (!navList) return { code, value: null }
      return { code, value: calcYtdMaxDrawdown(navList) }
    })
  }, [navLists]) // eslint-disable-line react-hooks/exhaustive-deps

  // extras（规模/业绩/回撤）
  const extras: PoolFundExtra[] = useMemo(() => {
    return codes.map((code, i) => {
      const navList = navLists[i] ?? []
      const sorted = [...navList].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
      return {
        ts_code: code,
        total_netasset: null,  // PK页不加载份额，规模显示'-'
        fd_share: null,
        ytd_ann: calcYtdAnn(navList),
        ytd_max_drawdown: calcYtdMaxDrawdown(navList),
        nav_date: sorted[0]?.nav_date ?? null,
      }
    })
  }, [navLists]) // eslint-disable-line react-hooks/exhaustive-deps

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
      {/* Header */}
      <div style={styles.header}>
        <button style={styles.backArrow} onClick={() => navigate(-1)}>‹</button>
        <span style={styles.headerTitle}>产品 PK（{codes.length}只）</span>
      </div>

      {/* ② 业绩走势（全宽图表） */}
      <div style={styles.chartSection}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionBar} />业绩走势
        </div>
        <div style={styles.timeRangeRow}>
          {(['ytd', '1m', '3m', '1y'] as TimeRange[]).map((r) => (
            <button
              key={r}
              style={{ ...styles.rangeBtn, ...(timeRange === r ? styles.rangeBtnActive : {}) }}
              onClick={() => setTimeRange(r)}
            >
              {r === 'ytd' ? '今年' : r === '1m' ? '近1月' : r === '3m' ? '近3月' : '近1年'}
            </button>
          ))}
        </div>
        {chartData.length === 0 ? (
          <div style={styles.chartLoading}>加载中...</div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: '#8898aa' }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#8898aa' }}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                formatter={(value: number) => [`${value?.toFixed(2)}%`, '']}
                labelStyle={{ fontSize: 11 }}
                contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e8f0fe' }}
              />
              {codes.map((code, i) => (
                navLists[i] && (
                  <Line
                    key={code}
                    type="monotone"
                    dataKey={code}
                    stroke={COLORS[i]}
                    strokeWidth={LINE_WIDTHS[i]}
                    dot={false}
                    connectNulls
                  />
                )
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
        {/* 图例 */}
        <div style={styles.legend}>
          {codes.map((code, i) => (
            <div key={code} style={styles.legendItem}>
              <span style={{ ...styles.legendDot, background: COLORS[i] }} />
              <span style={styles.legendLabel}>
                {funds[i]?.name?.slice(0, 6) ?? code}
              </span>
            </div>
          ))}
        </div>
        <div style={styles.chartNote}>超额收益率走势（即将上线）</div>
      </div>

      {/* ③ 风险控制（全宽图表） */}
      <div style={styles.chartSection}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionBar} />风险控制
        </div>
        <div style={styles.riskRow}>
          {codes.map((code, i) => {
            const dd = drawdownData[i]?.value
            const ytd = extras[i]?.ytd_ann
            return (
              <div key={code} style={styles.riskItem}>
                <div style={styles.riskName}>
                  <span style={{ ...styles.riskDot, background: COLORS[i] }} />
                  {funds[i]?.name?.slice(0, 5) ?? code}
                </div>
                <div style={styles.riskVal}>
                  <span style={styles.riskLabel}>最大回撤</span>
                  <span style={{ color: '#f04040', fontFamily: "'DM Mono', monospace", fontSize: 13 }}>
                    {dd != null ? `${dd.toFixed(2)}%` : '-'}
                  </span>
                </div>
                <div style={styles.riskVal}>
                  <span style={styles.riskLabel}>今年以来</span>
                  <span style={{
                    color: ytd != null ? (ytd > 0 ? '#f04040' : '#12b76a') : '#0d1f3c',
                    fontFamily: "'DM Mono', monospace", fontSize: 13,
                  }}>
                    {ytd != null ? `${ytd > 0 ? '+' : ''}${ytd.toFixed(2)}%` : '-'}
                  </span>
                </div>
                <div style={styles.riskVal}>
                  <span style={styles.riskLabel}>夏普比率</span>
                  <span style={{ color: '#8898aa', fontSize: 12 }}>-（待接入）</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ①④⑤⑥⑦：横滑列布局 */}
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
                portfolio={portfolios[i]}
                divs={divsList[i]}
                isSouthern={isSouthern}
                colWidth={colWidth}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 24 },
  empty: { color: '#8898aa', textAlign: 'center', padding: 32, fontSize: 14 },
  backBtn: {
    marginTop: 12, padding: '6px 20px', background: '#f0f6ff',
    border: '1px solid #c8dbff', borderRadius: 16, color: '#1677ff',
    fontSize: 13, cursor: 'pointer',
  },
  header: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    margin: '-12px -16px 0', padding: '12px 16px',
  },
  backArrow: {
    background: 'none', border: 'none', color: '#fff',
    fontSize: 24, cursor: 'pointer', lineHeight: 1, padding: '0 4px',
  },
  headerTitle: { fontSize: 15, fontWeight: 700, color: '#fff' },
  chartSection: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    padding: '12px 14px',
  },
  sectionTitle: {
    fontSize: 14, fontWeight: 700, color: '#0d1f3c',
    display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8,
  },
  sectionBar: {
    display: 'inline-block', width: 3, height: 13,
    background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2,
  },
  timeRangeRow: { display: 'flex', gap: 6, marginBottom: 8 },
  rangeBtn: {
    padding: '3px 10px', fontSize: 11,
    border: '1px solid #c8dbff', borderRadius: 12,
    background: '#f0f6ff', color: '#1677ff', cursor: 'pointer',
  },
  rangeBtnActive: {
    background: '#1677ff', color: '#fff', border: '1px solid #1677ff',
  },
  chartLoading: { height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8898aa', fontSize: 13 },
  legend: { display: 'flex', gap: 12, flexWrap: 'wrap' as const, marginTop: 6 },
  legendItem: { display: 'flex', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0, display: 'inline-block' },
  legendLabel: { fontSize: 11, color: '#8898aa' },
  chartNote: { fontSize: 11, color: '#b0bec5', marginTop: 4 },
  riskRow: { display: 'flex', gap: 8, flexWrap: 'wrap' as const },
  riskItem: {
    flex: '1 1 140px', background: '#f8fbff',
    borderRadius: 10, padding: '10px 12px',
    border: '1px solid #e8f0fe',
  },
  riskName: {
    fontSize: 12, fontWeight: 700, color: '#0d1f3c',
    display: 'flex', alignItems: 'center', gap: 5, marginBottom: 8,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
  },
  riskDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0, display: 'inline-block' },
  riskVal: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 4,
  },
  riskLabel: { fontSize: 11, color: '#8898aa' },
  colsWrap: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    overflow: 'hidden',
  },
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -30
```

期望：无新增错误。需要确认 `getFundBasic` 和 `getFundPortfolio` 已在 `tushare.ts` 中导出。

> 若报 `getFundBasic` 不存在，检查 `src/services/tushare.ts`：该函数已在现有文件中实现（第31行），直接导入即可。

- [ ] **Step 3: vite 构建验证**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx vite build 2>&1 | tail -5
```

期望：`built in XXXms`（exit 0）。

- [ ] **Step 4: 手动验证**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npm run dev
```

验证清单：
1. 从池详情页点击「发起产品 PK」，选择2-4只，点「开始 PK」进入 PK 页
2. PK 页顶部渐变蓝 header，显示"产品 PK（N只）"
3. 业绩走势图展示各产品折线，时间范围切换正常
4. 南方产品折线线宽更粗（2.5 vs 1.5）
5. 风险控制区域显示最大回撤/今年以来数值
6. 底部横滑列：1-2只填满屏幕，3-4只需横向滑动
7. 持仓列表显示前10大持仓，标注季报期
8. 费率信息从 PeerFund 直接读取（无额外 API）
9. 获奖信息显示占位文字"暂无获奖数据"

---

## Chunk 3: 更新 MEMORY.md

### Task 3: 更新内存文件

**Files:**
- Modify: `/Users/dyt/.claude/projects/-Users-dyt-cc-test-nanfang-pms/memory/MEMORY.md`

- [ ] **Step 1: 追加 Plan 4 记录**

追加内容：
```markdown
## 同业模块 Plan 4：PK 页（2026-03-28）
- **PKColumn**：单产品列组件（基本信息/持仓/费率/分红/获奖），南方产品列 header 用蓝色渐变背景
  - `getLatestPortfolio()` 取最新季报期（max end_date），返回前10持仓 + 季报标签（25Q3格式）
- **PeerPKPage**：
  - 从 URL `?codes=` 读取产品列表（最多4只）
  - 图表模块（②③）全宽展示，不在横滑列内
  - 列布局：1-2只 colWidth=(375-48)/count，3-4只 colWidth=220px 横滑
  - 业绩走势：adj_nav 为基准（无则 unit_nav），toChartData() 将第一个净值标准化为0%涨幅
  - mergeChartData() 按日期合并多只基金数据，key 为 ts_code（Recharts Line dataKey）
  - 夏普比率/超额收益率/跟踪误差均显示占位"-（待接入）"
```
