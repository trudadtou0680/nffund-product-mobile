import { useEffect, useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar,
  PieChart, Pie, Cell,
} from 'recharts'
import type { FundBasic, FundNav, FundPortfolio, FundDiv, FundManager } from '../../types'
import { getFundPortfolio, getFundDiv } from '../../services/tushare'

interface Props {
  fund: FundBasic
  navHistory: FundNav[]
  managers: FundManager[]
  manager: string
  pct_chg: number | null
  nav_date: string | null
  ytd_ann: number | null
  ytd_max_drawdown: number | null
  total_netasset: number | null
  scaleHistory: { date: string; scale: number }[]
  showManagerModal?: boolean
  onManagerModalClose?: () => void
}

const INFO_FIELDS: { label: string; key: keyof FundBasic }[] = [
  { label: '基金代码', key: 'ts_code' },
  { label: '基金名称', key: 'name' },
  { label: '管理公司', key: 'management' },
  { label: '托管银行', key: 'custodian' },
  { label: '基金类型', key: 'fund_type' },
  { label: '投资类型', key: 'invest_type' },
  { label: '成立日期', key: 'found_date' },
  { label: '上市日期', key: 'list_date' },
  { label: '基准指数', key: 'benchmark' },
  { label: '状态', key: 'status' },
]

const PIE_COLORS = ['#1677ff', '#e8a020', '#12b76a', '#f04040', '#8b5cf6']

function getPresetTags(fund: FundBasic): string[] {
  const tags: string[] = []
  if (fund.fund_type) tags.push(fund.fund_type)
  if (fund.market === 'E') tags.push('ETF')
  if (fund.fund_type?.includes('LOF')) tags.push('LOF')
  if (fund.fund_type === '股票型') tags.push('高风险')
  else if (fund.fund_type === '混合型') tags.push('中风险')
  else if (fund.fund_type === '债券型' || fund.fund_type === '货币型') tags.push('低风险')
  if ((fund.m_fee ?? 0) >= 1.5) tags.push('高费率')
  else tags.push('低费率')
  return tags
}

function fmtCode(ts_code: string): string { return ts_code.split('.')[0] }
function fmtName(name: string): string { return name.replace(/\s*[\(（].*?[\)）]\s*/g, '').trim() }
function fmtBenchmark(val: string): string { return val.replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim() }
function fmtDate(d: string | null | undefined) {
  if (!d || d.length < 8) return d ?? '-'
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`
}
function fmtScale(v: number | null): string {
  if (v == null) return '-'
  if (v >= 10000) return (v / 10000).toFixed(2) + '亿'
  return v.toFixed(2) + '万'
}
function fmtYM(ym: string): string {
  return `${ym.slice(0, 4)}/${ym.slice(4, 6)}`
}

// ─── 顶部指标卡片 ─────────────────────────────────
function MetricCard({ label, value, color, sub }: { label: string; value: string; color?: string; sub?: string }) {
  return (
    <div style={mcStyles.card}>
      <div style={mcStyles.label}>{label}</div>
      <div style={{ ...mcStyles.value, color: color ?? '#0d1f3c' }}>{value}</div>
      {sub && <div style={mcStyles.sub}>{sub}</div>}
    </div>
  )
}
const mcStyles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 1px 6px rgba(22,119,255,0.07)',
    padding: '12px 14px',
    display: 'flex', flexDirection: 'column', gap: 4,
  },
  label: { fontSize: 11, color: '#8898aa', lineHeight: 1.2 },
  value: { fontSize: 20, fontWeight: 700, fontFamily: "'DM Mono', monospace", lineHeight: 1.2 },
  sub: { fontSize: 10, color: '#b0bec5', marginTop: 1 },
}

// ─── section 标题 ──────────────────────────────────
function SectionTitle({ title }: { title: string }) {
  return (
    <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: '#0d1f3c', display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ display: 'inline-block', width: 3, height: 13, background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2 }} />
      {title}
    </h3>
  )
}

// ─── 基金经理分析弹窗 ──────────────────────────────
interface ManagerFundInfo {
  ts_code: string
  name: string
  ytd_ann: number | null
  found_date: string
}

function ManagerModal({ manager, allManagers, onClose }: {
  manager: FundManager
  allManagers: FundManager[]
  fundTsCode: string
  onClose: () => void
}) {
  const [managedFunds, setManagedFunds] = useState<ManagerFundInfo[]>([])
  const [loadingFunds, setLoadingFunds] = useState(true)

  useEffect(() => {
    // 用名称搜索该经理管理的产品（通过 fund_manager 接口无法反查，改用已有 fundBasic 的 manager 字段）
    // 简化：展示当前产品的经理任期 + 历任列表，不再重复拉所有产品
    setLoadingFunds(false)
    setManagedFunds([])
  }, [manager.name])

  const current = allManagers.filter((m) => !m.end_date)
  const past = allManagers.filter((m) => !!m.end_date)

  const tenure = (begin: string, end: string | null) => {
    const b = new Date(fmtDate(begin) ?? '')
    const e = end ? new Date(fmtDate(end) ?? '') : new Date()
    const months = Math.round((e.getTime() - b.getTime()) / (1000 * 60 * 60 * 24 * 30))
    if (months >= 12) return `${(months / 12).toFixed(1)}年`
    return `${months}个月`
  }

  return (
    <>
      <div style={modalStyles.overlay} onClick={onClose} />
      <div style={modalStyles.sheet}>
        <div style={modalStyles.header}>
          <span style={modalStyles.title}>基金经理详情</span>
          <button style={modalStyles.closeBtn} onClick={onClose}>✕</button>
        </div>
        <div style={modalStyles.body}>
          {/* 当前经理 */}
          <div style={modalStyles.group}>
            <div style={modalStyles.groupLabel}>现任经理</div>
            {current.length === 0 && <div style={modalStyles.empty}>-</div>}
            {current.map((m) => (
              <div key={m.name + m.begin_date} style={modalStyles.managerRow}>
                <div style={modalStyles.managerName}>{m.name}</div>
                <div style={modalStyles.managerMeta}>
                  任职：{fmtDate(m.begin_date)} 至今 · {tenure(m.begin_date, null)}
                </div>
              </div>
            ))}
          </div>

          {/* 历任经理 */}
          {past.length > 0 && (
            <div style={modalStyles.group}>
              <div style={modalStyles.groupLabel}>历任经理</div>
              {past
                .sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? ''))
                .map((m) => (
                  <div key={m.name + m.begin_date} style={modalStyles.managerRow}>
                    <div style={modalStyles.managerName}>{m.name}</div>
                    <div style={modalStyles.managerMeta}>
                      {fmtDate(m.begin_date)} → {fmtDate(m.end_date)} · {tenure(m.begin_date, m.end_date)}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {loadingFunds && <div style={modalStyles.empty}>加载中...</div>}
          {!loadingFunds && managedFunds.length === 0 && null}
        </div>
      </div>
    </>
  )
}

const modalStyles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(13,31,60,0.45)', zIndex: 200 },
  sheet: {
    position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)',
    width: '100%', maxWidth: 375,
    background: '#fff', borderRadius: '18px 18px 0 0',
    maxHeight: '75vh', display: 'flex', flexDirection: 'column',
    zIndex: 201, paddingBottom: 'env(safe-area-inset-bottom)',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 16px 12px',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    borderRadius: '18px 18px 0 0', flexShrink: 0,
  },
  title: { fontSize: 15, fontWeight: 700, color: '#fff' },
  closeBtn: {
    background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%',
    width: 28, height: 28, fontSize: 14, color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  body: { flex: 1, overflowY: 'auto', padding: '16px' },
  group: { marginBottom: 20 },
  groupLabel: { fontSize: 12, fontWeight: 700, color: '#1677ff', marginBottom: 10, paddingBottom: 6, borderBottom: '1px solid #f0f6ff' },
  managerRow: { padding: '10px 0', borderBottom: '1px solid #f8fbff' },
  managerName: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', marginBottom: 4 },
  managerMeta: { fontSize: 12, color: '#8898aa' },
  empty: { fontSize: 13, color: '#b0bec5', padding: '8px 0' },
  tip: { fontSize: 12, color: '#b0bec5', background: '#f8fbff', borderRadius: 8, padding: '10px 12px', lineHeight: 1.6 },
}

// ─── 主组件 ────────────────────────────────────────
export default function FundDetail({ fund, navHistory, managers, manager, pct_chg, nav_date, ytd_ann, ytd_max_drawdown, total_netasset, scaleHistory, showManagerModal: showManagerModalProp, onManagerModalClose }: Props) {
  const [portfolio, setPortfolio] = useState<FundPortfolio[]>([])
  const [divList, setDivList] = useState<FundDiv[]>([])
  const [showManagerModalLocal, setShowManagerModalLocal] = useState(false)

  const showManagerModal = showManagerModalProp ?? showManagerModalLocal
  const closeManagerModal = () => {
    onManagerModalClose?.()
  }

  useEffect(() => {
    getFundPortfolio(fund.ts_code).then((data) => {
      if (!data.length) return
      const latest = data.reduce((a, b) => a.end_date > b.end_date ? a : b)
      setPortfolio(data.filter((d) => d.end_date === latest.end_date))
    }).catch(() => {})
    getFundDiv(fund.ts_code).then(setDivList).catch(() => {})
  }, [fund.ts_code])

  const chartData = [...navHistory]
    .sort((a, b) => a.nav_date.localeCompare(b.nav_date))
    .map((n) => ({ date: fmtDate(n.nav_date), nav: n.unit_nav }))

  const pieData = (() => {
    if (!portfolio.length) return null
    const stkRatio = portfolio.reduce((sum, p) => sum + (p.stk_mkv_ratio ?? 0), 0)
    const capped = Math.min(stkRatio, 100)
    const rest = Math.max(0, 100 - capped)
    return [
      { name: '股票', value: parseFloat(capped.toFixed(2)) },
      { name: '其他', value: parseFloat(rest.toFixed(2)) },
    ].filter((d) => d.value > 0)
  })()

  const pctColor = (v: number | null) => v == null ? '#0d1f3c' : v > 0 ? '#f04040' : v < 0 ? '#12b76a' : '#8898aa'

  return (
    <div style={styles.container}>

      {/* 顶部指标卡片 */}
      <div style={styles.metricsGrid}>
        <MetricCard
          label={nav_date ? fmtDate(nav_date) : '当日涨幅'}
          value={pct_chg != null ? `${pct_chg > 0 ? '+' : ''}${pct_chg.toFixed(2)}%` : '-'}
          color={pctColor(pct_chg)}
        />
        <MetricCard
          label="今年以来年化"
          value={ytd_ann != null ? `${ytd_ann > 0 ? '+' : ''}${ytd_ann.toFixed(2)}%` : '-'}
          color={pctColor(ytd_ann)}
        />
        <MetricCard
          label="最大回撤"
          value={ytd_max_drawdown != null ? `${ytd_max_drawdown.toFixed(2)}%` : '-'}
          color="#12b76a"
        />
        <MetricCard label="规模" value={fmtScale(total_netasset)} />
      </div>

      {/* 产品标签 */}
      <div style={styles.section}>
        <SectionTitle title="产品标签" />
        <div style={styles.tagRow}>
          {getPresetTags(fund).map((t) => (
            <span key={t} style={styles.tagChip}>{t}</span>
          ))}
        </div>
      </div>

      {/* 基本信息 */}
      <div style={styles.section}>
        <SectionTitle title="基本信息" />
        <div style={styles.grid}>
          {INFO_FIELDS.map(({ label, key }) => {
            const raw = String(fund[key] ?? '-')
            let display: string
            if (key === 'ts_code') display = fmtCode(raw)
            else if (key === 'name') display = fmtName(raw)
            else if (key === 'benchmark') display = fmtBenchmark(raw)
            else display = fmtDate(raw)
            return (
              <div key={key} style={key === 'benchmark' ? { ...styles.field, gridColumn: 'span 2' } : styles.field}>
                <span style={styles.label}>{label}</span>
                <span style={styles.value}>{display}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* 净值走势 */}
      {chartData.length > 1 && (
        <div style={styles.section}>
          <SectionTitle title="净值走势" />
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData} margin={{ left: -10, right: 8, top: 4, bottom: 0 }}>
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#8898aa' }} tickLine={false} interval="preserveStartEnd" />
              <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10, fill: '#8898aa' }} tickLine={false} />
              <Tooltip
                formatter={(v: number) => [v.toFixed(4), '单位净值']}
                contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e8f0fe' }}
              />
              <Line type="monotone" dataKey="nav" stroke="#1677ff" dot={false} strokeWidth={2} name="单位净值" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 规模走势 */}
      {scaleHistory.length > 1 && (
        <div style={styles.section}>
          <SectionTitle title="规模走势（亿元）" />
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={scaleHistory} margin={{ left: -10, right: 8, top: 4, bottom: 0 }}>
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#8898aa' }} tickLine={false} tickFormatter={fmtYM} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 10, fill: '#8898aa' }} tickLine={false} tickFormatter={(v) => v.toFixed(1)} />
              <Tooltip
                formatter={(v: number) => [`${v.toFixed(2)}亿`, '规模']}
                labelFormatter={fmtYM}
                contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e8f0fe' }}
              />
              <Bar dataKey="scale" fill="#1677ff" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 持有资产类型 */}
      <div style={styles.section}>
        <SectionTitle title="持有资产类型" />
        {pieData ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <ResponsiveContainer width={160} height={160}>
              <PieChart>
                <Pie
                  data={pieData} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" innerRadius={44} outerRadius={72}
                  paddingAngle={2}
                >
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number) => [`${v}%`, '']} contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e8f0fe' }} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {pieData.map((d, i) => (
                <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: PIE_COLORS[i], display: 'inline-block', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: '#0d1f3c', flex: 1 }}>{d.name}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: PIE_COLORS[i], fontFamily: "'DM Mono', monospace" }}>{d.value}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={styles.noData}>暂无持仓数据</div>
        )}
      </div>

      {/* 分红情况 */}
      <div style={styles.section}>
        <SectionTitle title="分红情况" />
        {divList.length ? (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>{['公告日', '基准日', '除息日', '每份(元)', '状态'].map((h) => <th key={h} style={styles.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {divList.slice(0, 20).map((d, i) => (
                  <tr key={i} style={styles.tr}>
                    <td style={styles.td}>{fmtDate(d.ann_date)}</td>
                    <td style={styles.td}>{fmtDate(d.base_date)}</td>
                    <td style={styles.td}>{fmtDate(d.ex_date)}</td>
                    <td style={styles.td}>{d.div_cash != null ? d.div_cash.toFixed(4) : '-'}</td>
                    <td style={styles.td}>{d.div_proc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={styles.noData}>暂无分红记录</div>
        )}
      </div>

      {/* 基金经理弹窗 */}
      {showManagerModal && managers.length > 0 && (
        <ManagerModal
          manager={managers.find((m) => !m.end_date) ?? managers[managers.length - 1]}
          allManagers={managers}
          fundTsCode={fund.ts_code}
          onClose={closeManagerModal}
        />
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: { display: 'flex', flexDirection: 'column', gap: 12 },
  metricsGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  section: {
    background: '#fff', borderRadius: 14, padding: '14px 16px',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    border: '1px solid #e8f0fe',
  },
  noData: { color: '#b0bec5', fontSize: 13, padding: '12px 0' },
  tagRow: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  tagChip: { fontSize: 11, background: '#f0f6ff', color: '#1677ff', padding: '3px 8px', borderRadius: 20, border: '1px solid #c8dbff' },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px' },
  field: { display: 'flex', flexDirection: 'column', gap: 2 },
  label: { fontSize: 11, color: '#8898aa' },
  value: { fontSize: 13, color: '#0d1f3c' },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
  th: { padding: '8px 8px', textAlign: 'left', background: '#f0f6ff', color: '#1677ff', fontWeight: 600, borderBottom: '1px solid #c8dbff', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid #f0f6ff' },
  td: { padding: '8px 8px', color: '#0d1f3c', whiteSpace: 'nowrap' },
}
