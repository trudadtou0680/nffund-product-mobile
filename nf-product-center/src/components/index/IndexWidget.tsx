import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { HotIndex } from '../../types'
import { getFundNav } from '../../services/tushare'
import { useStore } from '../../store'

interface Props {
  index: HotIndex
}

function PctSpan({ value }: { value: number | null }) {
  if (value === null) return <span style={{ color: '#b0bec5', fontSize: 12 }}>-</span>
  const color = value > 0 ? '#f04040' : value < 0 ? '#12b76a' : '#8898aa'
  return <span style={{ color, fontSize: 12, fontWeight: 700 }}>{value > 0 ? '+' : ''}{value.toFixed(2)}%</span>
}

export default function IndexWidget({ index }: Props) {
  const { info, daily, linkedFunds } = index
  const navigate = useNavigate()
  const fetchHoldingScores = useStore((s) => s.fetchHoldingScores)
  const [modalOpen, setModalOpen] = useState(false)
  const [fundPcts, setFundPcts] = useState<Record<string, number | null>>({})

  const isUp = (daily?.pct_chg ?? 0) >= 0
  const color = isUp ? '#e74c3c' : '#27ae60'
  const sign = isUp ? '+' : ''

  const handleOpen = async () => {
    setModalOpen(true)
    fetchHoldingScores(info.ts_code)
    if (linkedFunds.length) {
      const missing = linkedFunds.filter((f) => !(f.ts_code in fundPcts))
      if (!missing.length) return
      const results = await Promise.allSettled(
        missing.map((f) => getFundNav(f.ts_code))
      )
      const updates: Record<string, number | null> = {}
      missing.forEach((f, i) => {
        const r = results[i]
        if (r.status === 'fulfilled' && r.value.length >= 2) {
          const sorted = [...r.value].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
          updates[f.ts_code] = sorted[1].unit_nav
            ? (sorted[0].unit_nav / sorted[1].unit_nav - 1) * 100
            : null
        } else {
          updates[f.ts_code] = null
        }
      })
      setFundPcts((prev) => ({ ...prev, ...updates }))
    }
  }

  return (
    <>
      {/* 指数卡片 */}
      <div style={styles.card} onClick={handleOpen}>
        <div style={styles.name}>{info.name || info.ts_code}</div>
        <div style={styles.close}>{daily?.close?.toFixed(2) ?? '-'}</div>
        <div style={{ ...styles.pct, color }}>{daily ? `${sign}${daily.pct_chg?.toFixed(2)}%` : '-'}</div>
        {linkedFunds.length > 0 && (
          <div style={styles.hint}>{linkedFunds.length}只关联产品 →</div>
        )}
      </div>

      {/* 关联产品弹窗 */}
      {modalOpen && (
        <>
          <div style={styles.overlay} onClick={() => setModalOpen(false)} />
          <div style={styles.sheet}>
            {/* 弹窗头部 */}
            <div style={styles.sheetHeader}>
              <div>
                <div style={styles.sheetTitle}>{info.name || info.ts_code}</div>
                <div style={{ ...styles.sheetPct, color }}>
                  {daily ? `${sign}${daily.pct_chg?.toFixed(2)}%` : '-'}
                  <span style={styles.sheetClose}> · {daily?.close?.toFixed(2) ?? '-'}</span>
                </div>
              </div>
              <button style={styles.closeBtn} onClick={() => setModalOpen(false)}>✕</button>
            </div>

            {/* 产品列表 */}
            <div style={styles.listWrap}>
              {linkedFunds.length === 0 ? (
                <div style={styles.empty}>暂无关联南方基金产品</div>
              ) : (
                [...linkedFunds]
                  .sort((a, b) => {
                    const pa = fundPcts[a.ts_code] ?? null
                    const pb = fundPcts[b.ts_code] ?? null
                    // 有涨幅的排前面，无涨幅的排最后
                    if (pa !== null && pb !== null) {
                      if (pb !== pa) return pb - pa
                      return a.name.localeCompare(b.name, 'zh')
                    }
                    if (pa !== null) return -1
                    if (pb !== null) return 1
                    return a.name.localeCompare(b.name, 'zh')
                  })
                  .map((f) => (
                  <div
                    key={f.ts_code}
                    style={styles.fundRow}
                    onClick={() => { setModalOpen(false); navigate(`/products/${f.ts_code}`) }}
                  >
                    <div style={styles.fundName}>{f.name}</div>
                    <div style={styles.fundRight}>
                      {f.holdingScore === null && f.market === 'O' && (
                        <span style={styles.holdingLoading}>…</span>
                      )}
                      {f.holdingScore != null && f.holdingScore > 0 && (
                        <span style={styles.holdingText}>持仓 {f.holdingScore.toFixed(0)}%</span>
                      )}
                      <PctSpan value={fundPcts[f.ts_code] ?? null} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    borderLeft: '3px solid #1677ff',
    flexShrink: 0, width: 160,
    padding: '10px 12px',
    boxShadow: '0 2px 10px rgba(22,119,255,0.08)',
    cursor: 'pointer',
  },
  name: { fontSize: 12, color: '#8898aa', marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  close: { fontSize: 18, fontWeight: 700, color: '#0d1f3c', lineHeight: 1.2 },
  pct: { fontSize: 12, fontWeight: 700, marginBottom: 6 },
  hint: { fontSize: 11, color: '#1677ff', marginTop: 4 },

  // 弹窗
  overlay: { position: 'fixed', inset: 0, background: 'rgba(13,31,60,0.45)', zIndex: 100 },
  sheet: {
    position: 'fixed', bottom: 0, left: 0, right: 0,
    width: '100%', maxWidth: 375, margin: '0 auto',
    background: '#fff', borderRadius: '18px 18px 0 0',
    maxHeight: '75vh', display: 'flex', flexDirection: 'column',
    zIndex: 101, paddingBottom: 'env(safe-area-inset-bottom)',
  },
  sheetHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    padding: '16px 16px 12px',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    borderRadius: '18px 18px 0 0',
    flexShrink: 0,
  },
  sheetTitle: { fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 4 },
  sheetPct: { fontSize: 16, fontWeight: 700 },
  sheetClose: { fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: 400 },
  closeBtn: {
    background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%',
    width: 28, height: 28, fontSize: 14, color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  listWrap: { overflowY: 'auto', flex: 1 },
  fundRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '12px 16px', borderBottom: '1px solid #f0f6ff', cursor: 'pointer',
  },
  fundName: { fontSize: 13, color: '#0d1f3c', flex: 1, marginRight: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  fundRight: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 },
  holdingLoading: { fontSize: 11, color: '#b0bec5' },
  holdingText: { fontSize: 11, color: '#8898aa', whiteSpace: 'nowrap' as const },
  empty: { padding: '32px 16px', textAlign: 'center', color: '#b0bec5', fontSize: 13 },
}
