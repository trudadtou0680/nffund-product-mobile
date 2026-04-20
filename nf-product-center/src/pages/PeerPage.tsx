// src/pages/PeerPage.tsx
import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import PoolCard from '../components/peer/PoolCard'
import PoolEditModal from '../components/peer/PoolEditModal'
import TopActiveEquity from '../components/peer/TopActiveEquity'
import type { PeerPool } from '../types/peer'

export default function PeerPage() {
  const navigate = useNavigate()
  const { pools, peerLoading, poolExtras, loadPools, deletePool, ensureFundIndex, fetchPoolExtras } = useStore()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingPool, setEditingPool] = useState<PeerPool | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    loadPools()
    ensureFundIndex()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleNew = () => {
    setEditingPool(null)
    setModalOpen(true)
  }

  // 搜索过滤：匹配池名称 或 池内任意产品名称/代码
  const filteredPools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return pools
    return pools.filter((pool) =>
      pool.name.toLowerCase().includes(q) ||
      pool.funds.some(
        (f) => f.name.toLowerCase().includes(q) || f.ts_code.toLowerCase().includes(q)
      )
    )
  }, [pools, searchQuery])

  return (
    <div style={styles.page}>
      {/* 主动权益涨幅前5 */}
      <TopActiveEquity />

      {/* 标题行 */}
      <div style={styles.header}>
        <div style={styles.titleRow}>
          <span style={styles.titleBar} />
          <span style={styles.title}>同业池</span>
        </div>
        <button style={styles.newBtn} onClick={handleNew}>+ 新建</button>
      </div>

      {/* 搜索框（有池时才显示） */}
      {pools.length > 0 && (
        <div style={styles.searchWrap}>
          <input
            style={styles.searchInput}
            placeholder="搜索池名称或产品名称..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button style={styles.clearBtn} onClick={() => setSearchQuery('')}>✕</button>
          )}
        </div>
      )}

      {/* 池列表 */}
      {peerLoading ? (
        <div style={styles.loading}>加载中...</div>
      ) : pools.length === 0 ? (
        <div style={styles.empty}>
          <div style={styles.emptyIcon}>◈</div>
          <div style={styles.emptyText}>还没有同业池</div>
          <div style={styles.emptyHint}>点击右上角「+ 新建」创建第一个同业池</div>
          <button style={styles.emptyBtn} onClick={handleNew}>新建同业池</button>
        </div>
      ) : filteredPools.length === 0 ? (
        <div style={styles.noResult}>未找到匹配的同业池或产品</div>
      ) : (
        <div>
          {filteredPools.map((pool) => (
            <PoolCard
              key={pool.id}
              pool={pool}
              extras={poolExtras[pool.id] ?? {}}
              extrasLoading={!poolExtras[pool.id]}
              onClick={() => navigate(`/peer/${pool.id}`)}
              onDelete={() => deletePool(pool.id)}
              onExpand={() => fetchPoolExtras(pool.id)}
            />
          ))}
        </div>
      )}

      {modalOpen && (
        <PoolEditModal
          pool={editingPool}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false)
            loadPools()
          }}
        />
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { display: 'flex', flexDirection: 'column', gap: 0 },
  header: {
    display: 'flex', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 12,
  },
  titleRow: { display: 'flex', alignItems: 'center', gap: 6 },
  titleBar: {
    display: 'inline-block', width: 3, height: 13,
    background: 'linear-gradient(180deg,#1677ff,#0ea5e9)',
    borderRadius: 2,
  },
  title: { fontSize: 16, fontWeight: 700, color: '#0d1f3c' },
  newBtn: {
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20,
    padding: '6px 14px', fontSize: 13, fontWeight: 600,
    cursor: 'pointer',
  },
  searchWrap: {
    position: 'relative', marginBottom: 12,
  },
  searchInput: {
    width: '100%', padding: '8px 32px 8px 12px', fontSize: 13,
    border: '1.5px solid #c8dbff', borderRadius: 10,
    outline: 'none', color: '#0d1f3c', background: '#fff',
    boxSizing: 'border-box' as const,
  },
  clearBtn: {
    position: 'absolute', right: 10, top: '50%',
    transform: 'translateY(-50%)',
    background: 'none', border: 'none', color: '#b0bec5',
    fontSize: 12, cursor: 'pointer', padding: 2,
  },
  loading: { color: '#8898aa', fontSize: 13, textAlign: 'center', padding: 24 },
  noResult: { color: '#8898aa', fontSize: 13, textAlign: 'center', padding: '24px 0' },
  empty: {
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    padding: '48px 16px', gap: 8,
  },
  emptyIcon: { fontSize: 40, color: '#c8dbff', marginBottom: 4 },
  emptyText: { fontSize: 15, fontWeight: 600, color: '#0d1f3c' },
  emptyHint: { fontSize: 13, color: '#8898aa', textAlign: 'center' },
  emptyBtn: {
    marginTop: 12,
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20,
    padding: '8px 24px', fontSize: 14, cursor: 'pointer',
  },
}
