import { useNavigate } from 'react-router-dom'
import { useRef, useEffect } from 'react'
import type { FundBasic, FundExtra } from '../../types'

interface Props {
  funds: FundBasic[]
  loading?: boolean
  extras: Record<string, FundExtra>
  onVisible: (ts_code: string) => void
}

function PctText({ value }: { value: number | null }) {
  if (value === null) return <span style={{ color: '#b0bec5' }}>-</span>
  const color = value > 0 ? '#f04040' : value < 0 ? '#12b76a' : '#8898aa'
  return <span style={{ color, fontWeight: 700 }}>{value > 0 ? '+' : ''}{value.toFixed(2)}%</span>
}

function fmtScale(v: number | null | undefined): string {
  if (v == null) return '-'
  if (v >= 10000) return (v / 10000).toFixed(2) + '亿'
  return v.toFixed(2) + '万'
}

function fmtDate(d: string | null | undefined) {
  if (!d || d.length < 8) return '-'
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`
}

function getPresetTags(fund: FundBasic): string[] {
  const tags: string[] = []
  if (fund.fund_type) tags.push(fund.fund_type)
  if (fund.market === 'E') tags.push('ETF')
  if (fund.fund_type?.includes('LOF')) tags.push('LOF')
  if ((fund.m_fee ?? 0) >= 1.5) tags.push('高费率')
  else tags.push('低费率')
  return tags.slice(0, 3)
}

function FundCard({ fund, extra, onVisible, onClick }: {
  fund: FundBasic
  extra: FundExtra | undefined
  onVisible: (code: string) => void
  onClick: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { onVisible(fund.ts_code); obs.disconnect() }
    }, { threshold: 0.1 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [fund.ts_code, onVisible])

  const tags = getPresetTags(fund)

  return (
    <div ref={ref} style={styles.card} onClick={onClick}>
      <div style={styles.cardTop}>
        <div style={styles.cardLeft}>
          <div style={styles.fundName}>{fund.name}</div>
          <div style={styles.fundMeta}>
            {tags.map((t) => <span key={t} style={styles.tag}>{t}</span>)}
            <span style={styles.metaText}>{fmtDate(fund.found_date)} 成立</span>
          </div>
        </div>
        <div style={styles.cardRight}>
          <div style={styles.pctLabel}>{extra?.nav_date ? fmtDate(extra.nav_date) : '当日'}</div>
          <PctText value={extra?.pct_chg ?? null} />
        </div>
      </div>
      <div style={styles.cardBottom}>
        <span style={styles.metaText}>经理：{extra?.manager ?? '...'}</span>
        <span style={styles.metaText}>托管：{fund.custodian || '-'}</span>
        <span style={styles.metaText}>今年年化：<PctText value={extra?.ytd_ann ?? null} /></span>
        <span style={styles.metaText}>最大回撤：<PctText value={extra?.ytd_max_drawdown != null ? -extra.ytd_max_drawdown : null} /></span>
        <span style={styles.metaText}>规模：{fmtScale(extra?.total_netasset)}</span>
      </div>
    </div>
  )
}

export default function FundTable({ funds, loading, extras, onVisible }: Props) {
  const navigate = useNavigate()

  if (loading) return <div style={styles.center}>加载中...</div>
  if (!funds.length) return <div style={styles.center}>暂无数据</div>

  return (
    <div style={styles.list}>
      {funds.map((f) => (
        <FundCard
          key={f.ts_code}
          fund={f}
          extra={extras[f.ts_code]}
          onVisible={onVisible}
          onClick={() => navigate(`/products/${f.ts_code}`)}
        />
      ))}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  list: { display: 'flex', flexDirection: 'column', gap: 10 },
  card: {
    background: '#fff', borderRadius: 14, padding: '14px',
    cursor: 'pointer',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    border: '1px solid #e8f0fe',
    borderLeft: '3px solid #1677ff',
    transition: 'box-shadow 0.2s, transform 0.1s',
  },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  cardLeft: { flex: 1, minWidth: 0, marginRight: 12 },
  cardRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 },
  fundName: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', marginBottom: 4, lineHeight: 1.3 },
  fundMeta: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  tag: { fontSize: 11, background: '#f0f6ff', color: '#1677ff', padding: '1px 7px', borderRadius: 4, border: '1px solid #c8dbff' },
  metaText: { fontSize: 12, color: '#8898aa' },
  pctLabel: { fontSize: 11, color: '#8898aa' },
  cardBottom: { display: 'flex', gap: 12, flexWrap: 'wrap', borderTop: '1px solid #f0f6ff', paddingTop: 8, marginTop: 2 },
  center: { textAlign: 'center', padding: 40, color: '#8898aa', fontSize: 14 },
}
