// src/pages/PeerPoolPage.tsx
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import PeerCompareTable from '../components/peer/PeerCompareTable'
import PeerAIAnalysis from '../components/peer/PeerAIAnalysis'
import PoolEditModal from '../components/peer/PoolEditModal'
import type { PeerFund, PeerPool, PoolFundExtra } from '../types/peer'

export default function PeerPoolPage() {
  const { poolId } = useParams<{ poolId: string }>()
  const navigate = useNavigate()
  const { pools, peerLoading, loadPools, fetchPoolExtras, poolExtras } = useStore()

  const [editOpen, setEditOpen] = useState(false)
  const [pkModalOpen, setPkModalOpen] = useState(false)
  const [pkSelected, setPkSelected] = useState<string[]>([])

  const pool: PeerPool | undefined = pools.find((p) => p.id === poolId)
  const extras = poolExtras[poolId ?? ''] ?? {}

  useEffect(() => {
    if (!pools.length) loadPools()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (pool && poolId) fetchPoolExtras(poolId)
  }, [pool?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleStartPK = () => {
    if (!pool) return
    const candidates = pool.funds.map((f) => f.ts_code)
    setPkSelected(candidates.slice(0, 4))
    setPkModalOpen(true)
  }

  const handlePKConfirm = () => {
    if (pkSelected.length < 2) { alert('请至少选择2只产品进行PK'); return }
    navigate(`/peer/${poolId}/pk?codes=${pkSelected.join(',')}`)
  }

  const togglePKSelect = (code: string) => {
    setPkSelected((prev) => {
      if (prev.includes(code)) return prev.filter((c) => c !== code)
      if (prev.length >= 4) { alert('最多选择4只产品'); return prev }
      return [...prev, code]
    })
  }

  if (peerLoading || (!pool && pools.length === 0)) {
    return <div style={styles.loading}>加载中...</div>
  }

  if (!pool) {
    return (
      <div style={styles.notFound}>
        <div>同业池不存在</div>
        <button style={styles.backBtn} onClick={() => navigate('/peer')}>返回</button>
      </div>
    )
  }

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <button style={styles.backArrow} onClick={() => navigate('/peer')}>‹</button>
        <div style={styles.headerTitle}>{pool.name}</div>
        <button style={styles.editBtn} onClick={() => setEditOpen(true)}>编辑</button>
      </div>

      {pool.funds.filter((f) => f.isSouthern).length > 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>
            <span style={styles.sectionBar} />
            南方基金产品
          </div>
          <div style={styles.southernScroll}>
            {pool.funds.filter((f) => f.isSouthern).map((f) => (
              <SouthernCard
                key={f.ts_code}
                fund={f}
                extra={extras[f.ts_code]}
                onClick={() => navigate(`/products/${f.ts_code}`)}
              />
            ))}
          </div>
        </div>
      )}

      <div style={styles.section}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionBar} />
          对比数据
        </div>
        <PeerCompareTable funds={pool.funds} extras={extras} />
      </div>

      <PeerAIAnalysis poolName={pool.name} funds={pool.funds} extras={extras} autoStart />

      <div style={styles.pkFooter}>
        <button style={styles.pkBtn} onClick={handleStartPK}>
          发起产品 PK（最多4只）
        </button>
      </div>

      {editOpen && (
        <PoolEditModal
          pool={pool}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); loadPools() }}
        />
      )}

      {pkModalOpen && (
        <>
          <div style={styles.overlay} onClick={() => setPkModalOpen(false)} />
          <div style={styles.pkSheet}>
            <div style={styles.pkHeader}>
              <span style={styles.pkTitle}>选择参与 PK 的产品（{pkSelected.length}/4）</span>
              <button style={styles.pkClose} onClick={() => setPkModalOpen(false)}>✕</button>
            </div>
            <div style={styles.pkList}>
              {pool.funds.map((f) => {
                const checked = pkSelected.includes(f.ts_code)
                return (
                  <div
                    key={f.ts_code}
                    style={{ ...styles.pkItem, ...(checked ? styles.pkItemChecked : {}) }}
                    onClick={() => togglePKSelect(f.ts_code)}
                  >
                    <div style={styles.pkFundName}>
                      {f.isSouthern && <span style={styles.southernDot} />}
                      {f.name}
                    </div>
                    <div style={{ ...styles.pkCheck, ...(checked ? styles.pkCheckActive : {}) }}>
                      {checked ? '✓' : ''}
                    </div>
                  </div>
                )
              })}
            </div>
            <div style={styles.pkFooterRow}>
              <button style={styles.pkConfirmBtn} onClick={handlePKConfirm}>开始 PK</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function SouthernCard({ fund, extra, onClick }: { fund: PeerFund; extra: PoolFundExtra | undefined; onClick: () => void }) {
  return (
    <div style={scStyles.card} onClick={onClick}>
      <div style={scStyles.name}>{fund.name}</div>
      <div style={scStyles.row}>
        <div style={scStyles.item}>
          <div style={scStyles.val}>
            {extra?.total_netasset != null ? (extra.total_netasset / 10000).toFixed(2) + '亿' : '-'}
          </div>
          <div style={scStyles.label}>规模</div>
        </div>
        <div style={scStyles.divider} />
        <div style={scStyles.item}>
          <div style={{ ...scStyles.val, color: extra?.ytd_ann != null ? (extra.ytd_ann > 0 ? '#f04040' : '#12b76a') : '#0d1f3c' }}>
            {extra?.ytd_ann != null ? `${extra.ytd_ann > 0 ? '+' : ''}${extra.ytd_ann.toFixed(2)}%` : '-'}
          </div>
          <div style={scStyles.label}>今年以来</div>
        </div>
        <div style={scStyles.divider} />
        <div style={scStyles.item}>
          <div style={{ ...scStyles.val, color: '#f04040' }}>
            {extra?.ytd_max_drawdown != null ? `${extra.ytd_max_drawdown.toFixed(2)}%` : '-'}
          </div>
          <div style={scStyles.label}>最大回撤</div>
        </div>
      </div>
    </div>
  )
}

const scStyles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    borderLeft: '4px solid #1677ff',
    boxShadow: '0 2px 12px rgba(22,119,255,0.12)',
    padding: '10px 12px', minWidth: 160, flex: '1 0 auto',
    cursor: 'pointer',
  },
  name: { fontSize: 12, color: '#0d1f3c', fontWeight: 700, marginBottom: 8, whiteSpace: 'nowrap' as const },
  row: { display: 'flex', alignItems: 'center', gap: 0 },
  item: { flex: 1, textAlign: 'center' as const },
  val: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', fontFamily: "'DM Mono', monospace" },
  label: { fontSize: 10, color: '#8898aa', marginTop: 2 },
  divider: { width: 1, height: 28, background: '#e8f0fe' },
}

const styles: Record<string, React.CSSProperties> = {
  page: { display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 80 },
  loading: { color: '#8898aa', textAlign: 'center', padding: 32, fontSize: 13 },
  notFound: { color: '#8898aa', textAlign: 'center', padding: 32, fontSize: 14 },
  backBtn: { marginTop: 12, padding: '6px 20px', background: '#f0f6ff', border: '1px solid #c8dbff', borderRadius: 16, color: '#1677ff', fontSize: 13, cursor: 'pointer' },
  header: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    margin: '-12px -16px 0', padding: '12px 16px',
  },
  backArrow: { background: 'none', border: 'none', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, padding: '0 4px' },
  headerTitle: { flex: 1, fontSize: 15, fontWeight: 700, color: '#fff' },
  editBtn: { background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: 12, padding: '4px 12px', fontSize: 13, color: '#fff', cursor: 'pointer' },
  section: { display: 'flex', flexDirection: 'column', gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', display: 'flex', alignItems: 'center', gap: 6 },
  sectionBar: { display: 'inline-block', width: 3, height: 13, background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2 },
  southernScroll: { display: 'flex', gap: 10, overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 4 },
  pkFooter: {
    position: 'fixed', bottom: 56, left: 0, right: 0,
    maxWidth: 375, margin: '0 auto',
    padding: '10px 16px', background: '#fff',
    borderTop: '1px solid #e8f0fe',
    boxShadow: '0 -2px 12px rgba(22,119,255,0.06)',
  },
  pkBtn: { width: '100%', padding: '11px 0', fontSize: 14, fontWeight: 600, background: 'linear-gradient(135deg, #1677ff, #0ea5e9)', color: '#fff', border: 'none', borderRadius: 20, cursor: 'pointer' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(13,31,60,0.45)', zIndex: 200 },
  pkSheet: {
    position: 'fixed', bottom: 0, left: 0, right: 0,
    width: '100%', maxWidth: 375, margin: '0 auto',
    background: '#fff', borderRadius: '18px 18px 0 0',
    maxHeight: '70vh', display: 'flex', flexDirection: 'column',
    zIndex: 201, paddingBottom: 'env(safe-area-inset-bottom)',
  },
  pkHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 16px 10px',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    borderRadius: '18px 18px 0 0',
  },
  pkTitle: { fontSize: 14, fontWeight: 700, color: '#fff' },
  pkClose: { background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: 26, height: 26, fontSize: 13, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  pkList: { flex: 1, overflowY: 'auto', padding: '0 16px' },
  pkItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 0', borderBottom: '1px solid #f0f6ff', cursor: 'pointer' },
  pkItemChecked: { background: '#f4f8ff', borderRadius: 8, padding: '11px 8px' },
  pkFundName: { fontSize: 13, color: '#0d1f3c', flex: 1, marginRight: 10, display: 'flex', alignItems: 'center', gap: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const },
  southernDot: { width: 6, height: 6, borderRadius: '50%', background: '#1677ff', flexShrink: 0, display: 'inline-block' },
  pkCheck: { width: 20, height: 20, borderRadius: '50%', border: '1.5px solid #c8dbff', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff' },
  pkCheckActive: { background: '#1677ff', border: '1.5px solid #1677ff' },
  pkFooterRow: { padding: '10px 16px', borderTop: '1px solid #f0f6ff' },
  pkConfirmBtn: { width: '100%', padding: '11px 0', fontSize: 14, fontWeight: 600, background: 'linear-gradient(135deg, #1677ff, #0ea5e9)', color: '#fff', border: 'none', borderRadius: 20, cursor: 'pointer' },
}
