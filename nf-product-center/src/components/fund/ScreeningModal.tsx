import { useState, useEffect } from 'react'
import type { FilterCondition, FilterMetric, FilterOperator } from '../../types'

interface Props {
  visible: boolean
  conditions: FilterCondition[]
  logic: 'AND' | 'OR'
  onApply: (conditions: FilterCondition[], logic: 'AND' | 'OR') => void
  onClose: () => void
}

const METRICS: { value: FilterMetric; label: string; isText?: boolean }[] = [
  { value: 'ytd_ann', label: '今年以来年化收益率(%)' },
  { value: 'ytd_max_drawdown', label: '最大回撤(%)' },
  { value: 'fund_type', label: '产品类型', isText: true },
  { value: 'stk_mkv_ratio', label: '权益仓位(%)' },
]

const OPERATORS: FilterOperator[] = ['>', '<', '>=', '<=', '=']

const FUND_TYPES = ['股票型', '混合型', '债券型', '货币型', '指数型']

function newCondition(): FilterCondition {
  return { id: String(Date.now() + Math.random()), metric: 'ytd_ann', operator: '>', value: '' }
}

export default function ScreeningModal({ visible, conditions, logic, onApply, onClose }: Props) {
  const [draft, setDraft] = useState<FilterCondition[]>(conditions)
  const [draftLogic, setDraftLogic] = useState<'AND' | 'OR'>(logic)

  useEffect(() => {
    if (visible) { setDraft(conditions); setDraftLogic(logic) }
  }, [visible])

  if (!visible) return null

  const update = (id: string, patch: Partial<FilterCondition>) =>
    setDraft((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))

  const remove = (id: string) => setDraft((prev) => prev.filter((c) => c.id !== id))

  const isText = (metric: FilterMetric) => METRICS.find((m) => m.value === metric)?.isText

  return (
    <>
      <div style={styles.overlay} onClick={onClose} />
      <div style={styles.sheet}>
        <div style={styles.header}>
          <span style={styles.title}>高级选品</span>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div style={styles.logicRow}>
          <span style={styles.logicLabel}>条件关系</span>
          {(['AND', 'OR'] as const).map((l) => (
            <button
              key={l}
              style={{ ...styles.logicBtn, ...(draftLogic === l ? styles.logicBtnActive : {}) }}
              onClick={() => setDraftLogic(l)}
            >
              {l === 'AND' ? '全部满足' : '任一满足'}
            </button>
          ))}
        </div>

        <div style={styles.condList}>
          {draft.length === 0 && <div style={styles.empty}>暂无条件，点击下方添加</div>}
          {draft.map((cond) => (
            <div key={cond.id} style={styles.condRow}>
              <select
                style={styles.select}
                value={cond.metric}
                onChange={(e) => update(cond.id, { metric: e.target.value as FilterMetric, value: '' })}
              >
                {METRICS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              {!isText(cond.metric) && (
                <select
                  style={{ ...styles.select, width: 64 }}
                  value={cond.operator}
                  onChange={(e) => update(cond.id, { operator: e.target.value as FilterOperator })}
                >
                  {OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
                </select>
              )}
              {isText(cond.metric) ? (
                <select
                  style={styles.select}
                  value={cond.value}
                  onChange={(e) => update(cond.id, { value: e.target.value })}
                >
                  <option value="">请选择</option>
                  {FUND_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              ) : (
                <input
                  type="number"
                  placeholder="数值"
                  style={styles.input}
                  value={cond.value}
                  onChange={(e) => update(cond.id, { value: e.target.value })}
                />
              )}
              <button style={styles.delBtn} onClick={() => remove(cond.id)}>✕</button>
            </div>
          ))}
        </div>

        <button style={styles.addBtn} onClick={() => setDraft((prev) => [...prev, newCondition()])}>
          + 添加条件
        </button>

        <div style={styles.footer}>
          <button style={styles.resetBtn} onClick={() => { setDraft([]); setDraftLogic('AND') }}>重置</button>
          <button style={styles.applyBtn} onClick={() => { onApply(draft.filter((c) => c.value !== ''), draftLogic); onClose() }}>
            应用{draft.filter((c) => c.value !== '').length > 0 ? `（${draft.filter((c) => c.value !== '').length}）` : ''}
          </button>
        </div>
      </div>
    </>
  )
}

const styles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(13,31,60,0.45)', zIndex: 100 },
  sheet: {
    position: 'fixed', bottom: 0, left: 0, right: 0,
    width: '100%', maxWidth: 375, margin: '0 auto',
    background: '#fff', borderRadius: '18px 18px 0 0',
    maxHeight: '80vh', overflowY: 'auto', zIndex: 101,
    boxSizing: 'border-box', paddingBottom: 'env(safe-area-inset-bottom)',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 16px 12px',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    borderRadius: '18px 18px 0 0',
  },
  title: { fontSize: 15, fontWeight: 700, color: '#fff' },
  closeBtn: { background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: 28, height: 28, fontSize: 14, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  logicRow: { display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: '1px solid #e8f0fe' },
  logicLabel: { fontSize: 13, color: '#8898aa', marginRight: 4 },
  logicBtn: { padding: '5px 14px', borderRadius: 20, border: '1px solid #c8dbff', background: '#f0f6ff', color: '#1677ff', fontSize: 12, cursor: 'pointer' },
  logicBtnActive: { background: '#1677ff', color: '#fff', borderColor: '#1677ff' },
  condList: { padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 },
  empty: { color: '#b0bec5', fontSize: 13, textAlign: 'center', padding: '12px 0' },
  condRow: { display: 'flex', gap: 6, alignItems: 'center' },
  select: { flex: 1, padding: '7px 6px', border: '1.5px solid #c8dbff', borderRadius: 8, fontSize: 12, background: '#f8fbff', color: '#0d1f3c', outline: 'none' },
  input: { width: 72, padding: '7px 8px', border: '1.5px solid #c8dbff', borderRadius: 8, fontSize: 12, outline: 'none', flexShrink: 0, background: '#f8fbff', color: '#0d1f3c' },
  delBtn: { background: 'none', border: 'none', color: '#b0bec5', fontSize: 14, cursor: 'pointer', padding: '0 2px', flexShrink: 0 },
  addBtn: {
    margin: '0 16px 12px', width: 'calc(100% - 32px)', padding: '9px',
    border: '1.5px dashed #e8a020', borderRadius: 10,
    background: '#fff8ed', color: '#e8a020',
    fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  footer: { display: 'flex', gap: 10, padding: '12px 16px 16px', borderTop: '1px solid #e8f0fe' },
  resetBtn: { flex: 1, padding: '10px', border: '1px solid #c8dbff', borderRadius: 12, background: '#f0f6ff', color: '#1677ff', fontSize: 14, cursor: 'pointer', fontWeight: 600 },
  applyBtn: {
    flex: 2, padding: '10px', border: 'none', borderRadius: 12,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
    boxShadow: '0 3px 10px rgba(22,119,255,0.3)',
  },
}
