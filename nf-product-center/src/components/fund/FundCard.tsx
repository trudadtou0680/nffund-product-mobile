import { useNavigate } from 'react-router-dom'
import type { FundBasic } from '../../types'

interface Props {
  fund: FundBasic
}

export default function FundCard({ fund }: Props) {
  const navigate = useNavigate()

  return (
    <div style={styles.card} onClick={() => navigate(`/products/${fund.ts_code}`)}>
      <div style={styles.code}>{fund.ts_code.split('.')[0]}</div>
      <div style={styles.name}>{fund.name}</div>
      <div style={styles.meta}>
        <span style={styles.tag}>{fund.fund_type}</span>
        <span style={styles.tag}>{fund.market === 'E' ? 'ETF' : 'LOF'}</span>
      </div>
      <div style={styles.mgmt}>{fund.management}</div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  card: { background: '#fff', borderRadius: 10, padding: '16px', cursor: 'pointer', boxShadow: '0 1px 6px rgba(0,0,0,0.06)', transition: 'box-shadow 0.2s' },
  code: { fontSize: 12, color: '#999', marginBottom: 4 },
  name: { fontSize: 15, fontWeight: 600, color: '#1a1a2e', marginBottom: 8 },
  meta: { display: 'flex', gap: 6, marginBottom: 6 },
  tag: { fontSize: 11, background: '#e8f4fd', color: '#1a6fc4', padding: '2px 8px', borderRadius: 4 },
  mgmt: { fontSize: 12, color: '#666' },
}
