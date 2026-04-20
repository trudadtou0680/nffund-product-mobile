// src/components/peer/PoolEditModal.tsx
import { useState } from 'react'
import { useStore } from '../../store'
import FundSearchPanel from './FundSearchPanel'
import type { PeerPool, PeerFund, FundIndexEntry } from '../../types/peer'

interface Props {
  pool: PeerPool | null
  onClose: () => void
  onSaved: () => void
}

function toPoolFund(entry: FundIndexEntry): PeerFund {
  return {
    ts_code: entry.ts_code,
    name: entry.name,
    management: entry.management,
    custodian: entry.custodian,
    fund_type: entry.fund_type,
    benchmark: entry.benchmark,
    market: entry.market,
    m_fee: entry.m_fee,
    c_fee: entry.c_fee,
    found_date: entry.found_date,
    isSouthern: entry.management?.includes('南方基金') ?? false,
  }
}

type Step = 'name' | 'funds'

export default function PoolEditModal({ pool, onClose, onSaved }: Props) {
  const { createPool, updatePoolFunds } = useStore()
  const [step, setStep] = useState<Step>(pool ? 'funds' : 'name')
  const [poolName, setPoolName] = useState(pool?.name ?? '')
  const [selected, setSelected] = useState<PeerFund[]>(pool?.funds ?? [])
  const [saving, setSaving] = useState(false)

  const handleToggle = (entry: FundIndexEntry) => {
    const isSelected = selected.some((f) => f.ts_code === entry.ts_code)
    if (isSelected) {
      setSelected((prev) => prev.filter((f) => f.ts_code !== entry.ts_code))
    } else {
      if (selected.length >= 20) { alert('最多添加20只产品'); return }
      setSelected((prev) => [...prev, toPoolFund(entry)])
    }
  }

  const handleSave = async () => {
    if (!poolName.trim()) return
    setSaving(true)
    try {
      if (pool) {
        await updatePoolFunds(pool.id, selected)
      } else {
        await createPool(poolName.trim(), selected)
      }
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div style={styles.overlay} onClick={onClose} />
      <div style={styles.sheet}>
        <div style={styles.sheetHeader}>
          <span style={styles.sheetTitle}>
            {pool ? `编辑「${pool.name}」` : step === 'name' ? '新建同业池' : `新建「${poolName}」`}
          </span>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {step === 'name' && (
          <div style={styles.nameStep}>
            <div style={styles.nameLabel}>同业池名称</div>
            <input
              style={styles.nameInput}
              placeholder='如：沪深300 ETF 同业'
              value={poolName}
              onChange={(e) => setPoolName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && poolName.trim()) setStep('funds') }}
              autoFocus
              maxLength={30}
            />
            <button
              style={{ ...styles.nextBtn, opacity: poolName.trim() ? 1 : 0.5 }}
              onClick={() => poolName.trim() && setStep('funds')}
            >
              下一步：选择产品
            </button>
          </div>
        )}

        {step === 'funds' && (
          <div style={styles.fundsStep}>
            <div style={styles.searchWrap}>
              <FundSearchPanel
                selected={selected}
                onToggle={handleToggle}
              />
            </div>
            {selected.length > 0 && (
              <div style={styles.selectedSummary}>
                已选 {selected.length}/20 只
                {selected.filter((f) => f.isSouthern).length > 0 && (
                  <span style={styles.southernCount}>（含 {selected.filter((f) => f.isSouthern).length} 只南方）</span>
                )}
              </div>
            )}
            <div style={styles.footer}>
              {!pool && <button style={styles.backBtn} onClick={() => setStep('name')}>返回</button>}
              <button style={{ ...styles.saveBtn, opacity: saving ? 0.7 : 1 }} onClick={handleSave} disabled={saving}>
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

const styles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(13,31,60,0.45)', zIndex: 200 },
  sheet: {
    position: 'fixed', bottom: 0, left: 0, right: 0,
    width: '100%', maxWidth: 375, margin: '0 auto',
    background: '#fff', borderRadius: '18px 18px 0 0',
    maxHeight: '88vh', display: 'flex', flexDirection: 'column',
    zIndex: 201, paddingBottom: 'env(safe-area-inset-bottom)',
  },
  sheetHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 16px 12px',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    borderRadius: '18px 18px 0 0', flexShrink: 0,
  },
  sheetTitle: { fontSize: 15, fontWeight: 700, color: '#fff' },
  closeBtn: {
    background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%',
    width: 28, height: 28, fontSize: 14, color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  nameStep: { padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 12 },
  nameLabel: { fontSize: 13, color: '#8898aa' },
  nameInput: { padding: '10px 14px', fontSize: 15, border: '1.5px solid #c8dbff', borderRadius: 10, outline: 'none', color: '#0d1f3c' },
  nextBtn: {
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20,
    padding: '10px 0', fontSize: 14, cursor: 'pointer', fontWeight: 600,
  },
  fundsStep: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' },
  searchWrap: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px 0' },
  selectedSummary: { padding: '8px 16px', fontSize: 12, color: '#8898aa', borderTop: '1px solid #f0f6ff', flexShrink: 0 },
  southernCount: { color: '#1677ff' },
  footer: { padding: '10px 16px', display: 'flex', gap: 10, borderTop: '1px solid #f0f6ff', flexShrink: 0 },
  backBtn: { flex: 1, padding: '10px 0', fontSize: 14, cursor: 'pointer', border: '1.5px solid #c8dbff', borderRadius: 20, background: '#f0f6ff', color: '#1677ff', fontWeight: 500 },
  saveBtn: { flex: 2, padding: '10px 0', fontSize: 14, cursor: 'pointer', background: 'linear-gradient(135deg, #1677ff, #0ea5e9)', color: '#fff', border: 'none', borderRadius: 20, fontWeight: 600 },
}
