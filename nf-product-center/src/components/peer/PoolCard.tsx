// src/components/peer/PoolCard.tsx
import { useState, useEffect } from 'react'
import type { PeerPool, PoolFundExtra } from '../../types/peer'

interface Props {
  pool: PeerPool
  extras: Record<string, PoolFundExtra>   // ts_code → extra（由父组件提供）
  extrasLoading: boolean
  onClick: () => void
  onDelete: () => void
  onExpand: () => void                    // 展开时触发数据加载
}

function formatDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} 更新`
}

function fmtScale(val: number | null | undefined): string {
  if (val == null) return '-'
  if (val >= 10000) return (val / 10000).toFixed(2) + '亿'
  return val.toFixed(0) + '万'
}

function fmtPct(val: number | null | undefined): string {
  if (val == null) return '-'
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toFixed(2)}%`
}

function pctColor(val: number | null | undefined): string {
  if (val == null) return '#8898aa'
  if (val > 0) return '#f04040'
  if (val < 0) return '#12b76a'
  return '#8898aa'
}

function getRankMap(
  pool: PeerPool,
  extras: Record<string, PoolFundExtra>,
  key: 'ytd_ann' | 'total_netasset' | 'ytd_max_drawdown',
): Record<string, number> {
  const desc = key !== 'ytd_max_drawdown' // 规模/今年以来降序；最大回撤升序（越小越好）
  const sorted = [...pool.funds].sort((a, b) => {
    const va = extras[a.ts_code]?.[key] ?? null
    const vb = extras[b.ts_code]?.[key] ?? null
    if (va !== null && vb !== null) return desc ? vb - va : va - vb
    if (va !== null) return -1
    if (vb !== null) return 1
    return 0
  })
  const map: Record<string, number> = {}
  sorted.forEach((f, i) => { map[f.ts_code] = i + 1 })
  return map
}

export default function PoolCard({ pool, extras, extrasLoading, onClick, onDelete, onExpand }: Props) {
  const southernCount = pool.funds.filter((f) => f.isSouthern).length
  const total = pool.funds.length
  const rankMap = getRankMap(pool, extras, 'ytd_ann')
  const scaleRankMap = getRankMap(pool, extras, 'total_netasset')
  const ddRankMap = getRankMap(pool, extras, 'ytd_max_drawdown')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [expanded, setExpanded] = useState(true)

  useEffect(() => {
    onExpand()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    setConfirmDelete(true)
  }

  const handleExpand = (e: React.MouseEvent) => {
    e.stopPropagation()
    const next = !expanded
    setExpanded(next)
    if (next) onExpand()
  }

  return (
    <div style={styles.card}>
      {/* 卡片头部：点击进入详情 */}
      <div style={styles.cardHead} onClick={onClick}>
        <div style={styles.left}>
          <div style={styles.name}>{pool.name}</div>
          <div style={styles.meta}>
            <span style={styles.count}>{total}只产品</span>
            {southernCount > 0 && (
              <span style={styles.southern}> · {southernCount}只南方</span>
            )}
            <span style={styles.dateSpan}> · {formatDate(pool.updatedAt)}</span>
          </div>
        </div>
        <div style={styles.right}>
          {confirmDelete ? (
            <div style={styles.confirmRow} onClick={(e) => e.stopPropagation()}>
              <button style={styles.confirmNo} onClick={() => setConfirmDelete(false)}>取消</button>
              <button style={styles.confirmYes} onClick={() => { setConfirmDelete(false); onDelete() }}>删除</button>
            </div>
          ) : (
            <>
              <button style={styles.deleteBtn} onClick={handleDelete}>✕</button>
              <button style={styles.expandBtn} onClick={handleExpand}>
                {expanded ? '▲' : '▼'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 展开：产品列表 + 业绩数据 */}
      {expanded && (
        <div style={styles.fundList}>
          {/* 表头 */}
          <div style={styles.tableHead}>
            <div style={styles.thName}>产品名称</div>
            <div style={styles.thYtd}>规模</div>
            <div style={styles.thYtd}>今年以来</div>
            <div style={styles.thYtd}>最大回撤</div>
          </div>
          {extrasLoading && !Object.keys(extras).length ? (
            <div style={styles.loadingRow}>加载中...</div>
          ) : (
            pool.funds.map((f) => {
              const e = extras[f.ts_code]
              return (
                <div key={f.ts_code} style={{ ...styles.fundRow, ...(f.isSouthern ? styles.fundRowSouthern : {}) }}>
                  <div style={styles.fundName}>
                    {f.isSouthern && <span style={styles.dot} />}
                    <span style={styles.fundNameText}>{f.name}</span>
                  </div>
                  <div style={{ ...styles.fundValYtd, color: '#0d1f3c' }}>
                    {fmtScale(e?.total_netasset)}
                    {e?.total_netasset != null && (
                      <span style={{ ...styles.rankTag, ...(scaleRankMap[f.ts_code] === 1 ? styles.rankTagFirst : {}) }}>
                        #{scaleRankMap[f.ts_code]}/{total}
                      </span>
                    )}
                  </div>
                  <div style={{ ...styles.fundValYtd, color: pctColor(e?.ytd_ann) }}>
                    {fmtPct(e?.ytd_ann)}
                    {e?.ytd_ann != null && (
                      <span style={{ ...styles.rankTag, ...(rankMap[f.ts_code] === 1 ? styles.rankTagFirst : {}) }}>
                        #{rankMap[f.ts_code]}/{total}
                      </span>
                    )}
                  </div>
                  <div style={{ ...styles.fundValYtd, color: e?.ytd_max_drawdown != null ? '#f04040' : '#8898aa' }}>
                    {e?.ytd_max_drawdown != null ? `${e.ytd_max_drawdown.toFixed(2)}%` : '-'}
                    {e?.ytd_max_drawdown != null && (
                      <span style={{ ...styles.rankTag, ...(ddRankMap[f.ts_code] === 1 ? styles.rankTagFirst : {}) }}>
                        #{ddRankMap[f.ts_code]}/{total}
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          )}
          <div style={styles.detailLink} onClick={onClick}>
            查看完整对比 →
          </div>
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff',
    border: '1px solid #e8f0fe',
    borderLeft: '3px solid #1677ff',
    borderRadius: 12,
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    marginBottom: 10,
    overflow: 'hidden',
  },
  cardHead: {
    padding: '12px 14px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    cursor: 'pointer',
  },
  left: { flex: 1 },
  name: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', marginBottom: 4 },
  meta: { fontSize: 12, color: '#8898aa' },
  count: { color: '#0d1f3c' },
  southern: { color: '#1677ff' },
  dateSpan: { color: '#b0bec5' },
  right: { display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 },
  deleteBtn: {
    background: 'none', border: 'none', color: '#b0bec5',
    fontSize: 13, cursor: 'pointer', padding: '4px 6px',
  },
  expandBtn: {
    background: 'none', border: 'none', color: '#1677ff',
    fontSize: 11, cursor: 'pointer', padding: '4px 6px',
  },
  confirmRow: { display: 'flex', gap: 6, alignItems: 'center' },
  confirmNo: {
    fontSize: 12, padding: '3px 10px', borderRadius: 12,
    border: '1px solid #c8dbff', background: '#f0f6ff',
    color: '#1677ff', cursor: 'pointer',
  },
  confirmYes: {
    fontSize: 12, padding: '3px 10px', borderRadius: 12,
    border: 'none', background: '#f04040',
    color: '#fff', cursor: 'pointer',
  },
  // 展开区域
  fundList: { borderTop: '1px solid #f0f6ff' },
  tableHead: {
    display: 'flex', alignItems: 'center',
    padding: '6px 14px',
    background: '#f8fbff',
    borderBottom: '1px solid #f0f6ff',
  },
  thName: { flex: 1, fontSize: 10, color: '#8898aa' },
  thVal: { width: 56, fontSize: 10, color: '#8898aa', textAlign: 'right' as const },
  thYtd: { width: 80, fontSize: 10, color: '#8898aa', textAlign: 'right' as const },
  fundRow: {
    display: 'flex', alignItems: 'center',
    padding: '8px 14px',
    borderBottom: '1px solid #f0f6ff',
  },
  fundRowSouthern: { background: '#f4f8ff' },
  fundName: { flex: 1, display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 },
  dot: {
    width: 5, height: 5, borderRadius: '50%',
    background: '#1677ff', flexShrink: 0, display: 'inline-block',
  },
  fundNameText: {
    fontSize: 12, color: '#0d1f3c',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
  },
  fundVal: {
    width: 56, fontSize: 12, textAlign: 'right' as const,
    fontFamily: "'DM Mono', monospace", color: '#8898aa', flexShrink: 0,
  },
  fundValYtd: {
    width: 80, fontSize: 12, textAlign: 'right' as const,
    fontFamily: "'DM Mono', monospace", color: '#8898aa', flexShrink: 0,
    display: 'flex', flexDirection: 'column' as const, alignItems: 'flex-end', gap: 2,
  },
  rankTag: {
    fontSize: 10, padding: '1px 5px', borderRadius: 8,
    background: '#f0f6ff', color: '#1677ff',
    fontFamily: 'inherit', fontWeight: 600,
  },
  rankTagFirst: {
    background: '#fff8ed', color: '#e8a020',
  },
  loadingRow: { padding: '12px 14px', fontSize: 12, color: '#b0bec5', textAlign: 'center' },
  detailLink: {
    padding: '8px 14px',
    fontSize: 12, color: '#1677ff',
    textAlign: 'right' as const,
    cursor: 'pointer',
    background: '#f8fbff',
  },
}
