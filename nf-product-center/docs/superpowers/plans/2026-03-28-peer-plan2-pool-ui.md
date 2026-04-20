# 同业模块 Plan 2：同业池管理 UI Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现同业池列表页（PeerPage）、池卡片（PoolCard）、新建/编辑弹窗（PoolEditModal）和全市场基金搜索面板（FundSearchPanel），用户可创建、查看、删除同业池并搜索全市场基金加入池中。

**Architecture:** 替换 PeerPage 占位内容；PoolEditModal 为底部 sheet 弹窗（分两步：命名→搜索），内嵌 FundSearchPanel；进入 PeerPage 时后台触发 ensureFundIndex 构建全市场索引；选中南方产品时展示 CompetitorRecommend 推荐（本计划实现推荐 UI 骨架，评分逻辑在 Plan 3 完整实现）。

**Tech Stack:** React 18, TypeScript, Zustand (PeerSlice), React Router v6，所有样式为 inline CSSProperties

**前置条件：** Plan 1 已完成（types/peer.ts、peerDb.ts、peerSlice.ts、store 合并、路由已注册）

**Spec:** `docs/superpowers/specs/2026-03-28-peer-module-design.md`

---

## 文件改动一览

| 操作 | 文件 | 职责 |
|------|------|------|
| 修改 | `src/pages/PeerPage.tsx` | 同业池列表页（替换占位） |
| 新建 | `src/components/peer/PoolCard.tsx` | 池列表卡片组件 |
| 新建 | `src/components/peer/PoolEditModal.tsx` | 新建/编辑池底部弹窗（两步流程） |
| 新建 | `src/components/peer/FundSearchPanel.tsx` | 全市场基金搜索面板（含筛选 chips） |
| 新建 | `src/components/peer/CompetitorRecommend.tsx` | 竞品推荐骨架（Phase 1：本地评分；持仓评分在 Plan 3 追加） |

---

## Chunk 1: PoolCard 与 PeerPage 列表

### Task 1: 新建 `src/components/peer/PoolCard.tsx`

**Files:**
- Create: `src/components/peer/PoolCard.tsx`

- [ ] **Step 1: 创建 PoolCard 组件**

```tsx
// src/components/peer/PoolCard.tsx
import type { PeerPool } from '../../types/peer'

interface Props {
  pool: PeerPool
  onClick: () => void
  onDelete: () => void
}

function formatDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} 更新`
}

export default function PoolCard({ pool, onClick, onDelete }: Props) {
  const southernCount = pool.funds.filter((f) => f.isSouthern).length
  const total = pool.funds.length

  const [confirmDelete, setConfirmDelete] = useState(false)

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    setConfirmDelete(true)
  }

  return (
    <div style={styles.card} onClick={onClick}>
      <div style={styles.left}>
        <div style={styles.name}>{pool.name}</div>
        <div style={styles.meta}>
          <span style={styles.count}>{total}只产品</span>
          {southernCount > 0 && (
            <span style={styles.southern}> · {southernCount}只南方</span>
          )}
        </div>
        <div style={styles.date}>{formatDate(pool.updatedAt)}</div>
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
            <span style={styles.arrow}>›</span>
          </>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff',
    border: '1px solid #e8f0fe',
    borderLeft: '3px solid #1677ff',
    borderRadius: 12,
    padding: '12px 14px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    cursor: 'pointer',
    marginBottom: 10,
  },
  left: { flex: 1 },
  name: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', marginBottom: 4 },
  meta: { fontSize: 12, color: '#8898aa', marginBottom: 2 },
  count: { color: '#0d1f3c' },
  southern: { color: '#1677ff' },
  date: { fontSize: 11, color: '#b0bec5' },
  right: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 },
  deleteBtn: {
    background: 'none', border: 'none', color: '#b0bec5',
    fontSize: 14, cursor: 'pointer', padding: '4px 6px',
  },
  arrow: { fontSize: 20, color: '#c8dbff' },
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
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

### Task 2: 替换 `src/pages/PeerPage.tsx`

**Files:**
- Modify: `src/pages/PeerPage.tsx`

- [ ] **Step 1: 完整替换文件内容**

```tsx
// src/pages/PeerPage.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import PoolCard from '../components/peer/PoolCard'
import PoolEditModal from '../components/peer/PoolEditModal'
import type { PeerPool } from '../types/peer'

export default function PeerPage() {
  const navigate = useNavigate()
  const { pools, peerLoading, loadPools, deletePool, ensureFundIndex } = useStore()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingPool, setEditingPool] = useState<PeerPool | null>(null)

  useEffect(() => {
    loadPools()
    ensureFundIndex() // 后台构建全市场索引，不阻塞页面
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleEdit = (pool: PeerPool) => {
    setEditingPool(pool)
    setModalOpen(true)
  }

  const handleNew = () => {
    setEditingPool(null)
    setModalOpen(true)
  }

  return (
    <div style={styles.page}>
      {/* 页面标题行 */}
      <div style={styles.header}>
        <div style={styles.titleRow}>
          <span style={styles.titleBar} />
          <span style={styles.title}>同业池</span>
        </div>
        <button style={styles.newBtn} onClick={handleNew}>+ 新建</button>
      </div>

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
      ) : (
        <div>
          {pools.map((pool) => (
            <PoolCard
              key={pool.id}
              pool={pool}
              onClick={() => navigate(`/peer/${pool.id}`)}
              onDelete={() => deletePool(pool.id)}
            />
          ))}
        </div>
      )}

      {/* 新建/编辑弹窗 */}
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
    alignItems: 'center', marginBottom: 14,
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
  loading: { color: '#8898aa', fontSize: 13, textAlign: 'center', padding: 24 },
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
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误（此时 PoolEditModal 未建，会有 module not found 错误，属预期，Task 3 修复）。

---

## Chunk 2: FundSearchPanel 基金搜索面板

### Task 3: 新建 `src/components/peer/FundSearchPanel.tsx`

**Files:**
- Create: `src/components/peer/FundSearchPanel.tsx`

- [ ] **Step 1: 创建搜索面板组件**

```tsx
// src/components/peer/FundSearchPanel.tsx
import { useState, useEffect, useRef } from 'react'
import { useStore } from '../../store'
import type { FundIndexEntry, PeerFund, SearchFilters } from '../../types/peer'

interface Props {
  selected: PeerFund[]
  onToggle: (fund: FundIndexEntry) => void   // 勾选/取消勾选
  onSouthernSelected?: (fund: FundIndexEntry | null) => void  // 选中南方产品时通知
}

const FUND_TYPES = ['股票型', '混合型', '债券型', '货币型', 'ETF联接']

function toFundKey(f: FundIndexEntry): string {
  return f.ts_code
}

export default function FundSearchPanel({ selected, onToggle, onSouthernSelected }: Props) {
  const { searchFunds, indexReady, indexBuilding } = useStore()
  const [keyword, setKeyword] = useState('')
  const [results, setResults] = useState<FundIndexEntry[]>([])
  const [filters, setFilters] = useState<SearchFilters>({})
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelledRef = useRef(false)

  const selectedCodes = new Set(selected.map((f) => f.ts_code))

  // debounce 搜索
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!keyword.trim() && Object.values(filters).every((v) => !v)) {
      setResults([])
      return
    }
    cancelledRef.current = false
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await searchFunds(keyword, filters)
        if (!cancelledRef.current) setResults(res.slice(0, 30))
      } finally {
        if (!cancelledRef.current) setLoading(false)
      }
    }, 300)
    return () => {
      cancelledRef.current = true
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [keyword, filters]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggle = (fund: FundIndexEntry) => {
    onToggle(fund)
    const isSouthern = fund.management?.includes('南方基金')
    if (!isSouthern) return
    if (!selectedCodes.has(fund.ts_code)) {
      // 刚选中南方产品
      onSouthernSelected?.(fund)
    } else {
      // 取消选中：通知父组件切换到其他南方产品或清空
      // 直接传 null，由父组件持有的 selected 状态决定是否还有南方产品
      const otherSouthern = selected.find((f) => f.ts_code !== fund.ts_code && f.isSouthern)
      // 从 results 中查找，找不到则传 null（父组件会清空推荐）
      const nextEntry = otherSouthern ? (results.find((r) => r.ts_code === otherSouthern.ts_code) ?? null) : null
      onSouthernSelected?.(nextEntry)
    }
  }

  return (
    <div style={styles.wrap}>
      {/* 搜索框 */}
      <div style={styles.searchRow}>
        <input
          style={styles.input}
          placeholder="搜索基金名称或代码..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          autoFocus
        />
        {indexBuilding && <span style={styles.indexTip}>索引构建中...</span>}
      </div>

      {/* 筛选 chips */}
      <div style={styles.filterRow}>
        {FUND_TYPES.map((t) => (
          <button
            key={t}
            style={{ ...styles.chip, ...(filters.fund_type === t ? styles.chipActive : {}) }}
            onClick={() => setFilters((f) => ({ ...f, fund_type: f.fund_type === t ? undefined : t }))}
          >
            {t}
          </button>
        ))}
        {Object.values(filters).some(Boolean) && (
          <button style={styles.clearChip} onClick={() => setFilters({})}>清除</button>
        )}
      </div>

      {/* 索引未就绪提示 */}
      {!indexReady && !indexBuilding && keyword.trim() && (
        <div style={styles.tip}>基金索引加载中，请稍候...</div>
      )}

      {/* 搜索结果 */}
      <div style={styles.list}>
        {loading && <div style={styles.tip}>搜索中...</div>}
        {!loading && results.length === 0 && keyword.trim() && (
          <div style={styles.tip}>未找到相关基金</div>
        )}
        {results.map((fund) => {
          const checked = selectedCodes.has(fund.ts_code)
          const isSouthern = fund.management?.includes('南方基金')
          return (
            <div
              key={fund.ts_code}
              style={{ ...styles.item, ...(checked ? styles.itemChecked : {}) }}
              onClick={() => handleToggle(fund)}
            >
              <div style={styles.itemLeft}>
                <div style={styles.fundName}>
                  {isSouthern && <span style={styles.southernDot} />}
                  {fund.name}
                </div>
                <div style={styles.fundMeta}>
                  {fund.ts_code} · {fund.management}
                </div>
              </div>
              <div style={{ ...styles.check, ...(checked ? styles.checkActive : {}) }}>
                {checked ? '✓' : ''}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 },
  searchRow: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 },
  input: {
    flex: 1, padding: '8px 12px', fontSize: 14,
    border: '1.5px solid #c8dbff', borderRadius: 10,
    outline: 'none', color: '#0d1f3c', background: '#fff',
  },
  indexTip: { fontSize: 11, color: '#b0bec5', flexShrink: 0 },
  filterRow: {
    display: 'flex', gap: 6, overflowX: 'auto',
    WebkitOverflowScrolling: 'touch', paddingBottom: 4, marginBottom: 8,
    flexShrink: 0,
  },
  chip: {
    flexShrink: 0, padding: '4px 10px', fontSize: 12,
    border: '1px solid #c8dbff', borderRadius: 14,
    background: '#f0f6ff', color: '#1677ff', cursor: 'pointer',
  },
  chipActive: {
    background: '#1677ff', color: '#fff', border: '1px solid #1677ff',
  },
  clearChip: {
    flexShrink: 0, padding: '4px 10px', fontSize: 12,
    border: '1px solid #f5d78e', borderRadius: 14,
    background: '#fff8ed', color: '#e8a020', cursor: 'pointer',
  },
  tip: { color: '#8898aa', fontSize: 13, textAlign: 'center', padding: '16px 0' },
  list: { flex: 1, overflowY: 'auto' },
  item: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '10px 0', borderBottom: '1px solid #f0f6ff', cursor: 'pointer',
  },
  itemChecked: { background: '#f4f8ff', borderRadius: 8, padding: '10px 6px' },
  itemLeft: { flex: 1, marginRight: 10 },
  fundName: {
    fontSize: 13, color: '#0d1f3c', fontWeight: 500,
    display: 'flex', alignItems: 'center', gap: 4,
    marginBottom: 2,
  },
  southernDot: {
    width: 6, height: 6, borderRadius: '50%',
    background: '#1677ff', flexShrink: 0,
    display: 'inline-block',
  },
  fundMeta: { fontSize: 11, color: '#8898aa' },
  check: {
    width: 20, height: 20, borderRadius: '50%',
    border: '1.5px solid #c8dbff', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, color: '#fff',
  },
  checkActive: { background: '#1677ff', border: '1.5px solid #1677ff' },
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

## Chunk 3: CompetitorRecommend 竞品推荐

### Task 4: 新建 `src/components/peer/CompetitorRecommend.tsx`

**Files:**
- Create: `src/components/peer/CompetitorRecommend.tsx`

- [ ] **Step 1: 创建竞品推荐组件（Phase 1：本地即时评分，持仓评分在 Plan 3 追加）**

```tsx
// src/components/peer/CompetitorRecommend.tsx
import { useState, useEffect } from 'react'
import { useStore } from '../../store'
import type { FundIndexEntry, PeerFund, CompetitorResult } from '../../types/peer'

interface Props {
  southernFund: FundIndexEntry   // 选中的南方产品
  selected: PeerFund[]           // 已在池中的产品（用于排除）
  onAdd: (fund: FundIndexEntry) => void
}

/** 提取基金名称关键词（去掉管理人前缀、ETF/A/C/LOF等后缀） */
function extractNameKeywords(name: string): string[] {
  return name
    .replace(/南方|北方|华夏|易方达|广发|嘉实|富国|汇添富|工银|建信/g, '')
    .replace(/(ETF|LOF|[A-Z]|\d+月|增强|指数|联接)$/g, '')
    .split(/[\s·]/)
    .filter((k) => k.length >= 2)
}

/** 本地即时评分（阶段1，无 API） */
function calcLocalScore(target: FundIndexEntry, candidate: FundIndexEntry): CompetitorResult {
  let score = 0
  const reasons: string[] = []

  // 跟踪指数：40分
  if (target.benchmark && candidate.benchmark) {
    const targetKeywords = target.benchmark.split(/[，,、\s]/).filter((k) => k.length >= 4)
    const hit = targetKeywords.some(
      (kw) => candidate.benchmark.includes(kw) || target.benchmark.includes(kw.slice(0, 4))
    )
    if (hit) {
      score += 40
      reasons.push('跟踪同一指数')
    }
  }

  // 基金类型：15分
  if (target.fund_type && candidate.fund_type === target.fund_type) {
    score += 15
    reasons.push('同一基金类型')
  } else if (
    target.fund_type &&
    candidate.fund_type &&
    target.fund_type.slice(0, 2) === candidate.fund_type.slice(0, 2)
  ) {
    score += 8
    reasons.push('同类基金')
  }

  // 名称关键词：15分
  const targetKws = extractNameKeywords(target.name)
  const candidateKws = extractNameKeywords(candidate.name)
  if (targetKws.length > 0) {
    const hits = targetKws.filter((kw) => candidateKws.some((ck) => ck.includes(kw) || kw.includes(ck)))
    if (hits.length > 0) {
      const nameScore = Math.round((hits.length / targetKws.length) * 15)
      score += nameScore
      reasons.push(`名称相似（${hits.join('/')}）`)
    }
  }

  return { fund: candidate, score, reasons }
}

export default function CompetitorRecommend({ southernFund, selected, onAdd }: Props) {
  const { searchFunds } = useStore()
  const [results, setResults] = useState<CompetitorResult[]>([])
  const [loading, setLoading] = useState(true)
  const selectedCodes = new Set(selected.map((f) => f.ts_code))

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setResults([])

    ;(async () => {
      // 用基金类型 + 名称关键词作为搜索词，拉取候选池
      const keywords = extractNameKeywords(southernFund.name)
      const kw = keywords[0] ?? southernFund.fund_type ?? ''
      const candidates = await searchFunds(kw, { fund_type: southernFund.fund_type })

      if (cancelled) return

      // 过滤：排除自身和已在池中的，排除南方自己的产品
      const filtered = candidates.filter(
        (c) =>
          c.ts_code !== southernFund.ts_code &&
          !selectedCodes.has(c.ts_code) &&
          !c.management?.includes('南方基金')
      )

      // 计算本地评分
      const scored = filtered
        .map((c) => calcLocalScore(southernFund, c))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)

      setLoading(false)
      if (!cancelled) {
        setResults(scored)
      }
    })()

    return () => { cancelled = true }
  }, [southernFund.ts_code]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={styles.wrap}>
      <div style={styles.header}>
        <span style={styles.headerBar} />
        <span style={styles.headerText}>智能竞品推荐</span>
        <span style={styles.headerSub}>基于「{southernFund.name}」</span>
      </div>

      {loading && <div style={styles.tip}>分析中...</div>}

      {!loading && results.length === 0 && (
        <div style={styles.tip}>暂未找到合适竞品</div>
      )}

      {results.map((r) => (
        <div key={r.fund.ts_code} style={styles.item}>
          <div style={styles.itemLeft}>
            <div style={styles.fundName}>{r.fund.name}</div>
            <div style={styles.reasons}>
              {r.reasons.map((reason) => (
                <span key={reason} style={styles.tag}>{reason}</span>
              ))}
            </div>
          </div>
          <div style={styles.itemRight}>
            <div style={styles.scoreBar}>
              <div style={{ ...styles.scoreFill, width: `${r.score}%` }} />
            </div>
            <button style={styles.addBtn} onClick={() => onAdd(r.fund)}>加入</button>
          </div>
        </div>
      ))}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    background: '#f4f8ff', borderRadius: 10,
    padding: '10px 12px', marginTop: 8,
  },
  header: { display: 'flex', alignItems: 'center', gap: 5, marginBottom: 10 },
  headerBar: {
    display: 'inline-block', width: 3, height: 12,
    background: 'linear-gradient(180deg,#1677ff,#0ea5e9)',
    borderRadius: 2, flexShrink: 0,
  },
  headerText: { fontSize: 13, fontWeight: 700, color: '#0d1f3c' },
  headerSub: { fontSize: 11, color: '#8898aa', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const },
  tip: { fontSize: 12, color: '#8898aa', textAlign: 'center', padding: '8px 0' },
  item: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '8px 0', borderBottom: '1px solid #e8f0fe',
  },
  itemLeft: { flex: 1, marginRight: 8 },
  fundName: { fontSize: 12, color: '#0d1f3c', fontWeight: 500, marginBottom: 4 },
  reasons: { display: 'flex', gap: 4, flexWrap: 'wrap' as const },
  tag: {
    fontSize: 10, padding: '1px 6px', borderRadius: 10,
    background: '#fff8ed', color: '#e8a020',
    border: '1px solid #f5d78e',
  },
  itemRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  scoreBar: {
    width: 40, height: 3, background: '#e8f0fe', borderRadius: 2, overflow: 'hidden',
  },
  scoreFill: {
    height: '100%', background: 'linear-gradient(90deg, #1677ff, #0ea5e9)',
    borderRadius: 2, transition: 'width 0.3s',
  },
  addBtn: {
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 12,
    padding: '3px 10px', fontSize: 11, cursor: 'pointer',
  },
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

## Chunk 4: PoolEditModal 新建/编辑弹窗

### Task 5: 新建 `src/components/peer/PoolEditModal.tsx`

**Files:**
- Create: `src/components/peer/PoolEditModal.tsx`

- [ ] **Step 1: 创建弹窗组件**

```tsx
// src/components/peer/PoolEditModal.tsx
import { useState } from 'react'
import { useStore } from '../../store'
import FundSearchPanel from './FundSearchPanel'
import CompetitorRecommend from './CompetitorRecommend'
import type { PeerPool, PeerFund, FundIndexEntry } from '../../types/peer'

interface Props {
  pool: PeerPool | null   // null = 新建，非null = 编辑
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
  const [activeSouthern, setActiveSouthern] = useState<FundIndexEntry | null>(null)
  const [saving, setSaving] = useState(false)

  const handleToggle = (entry: FundIndexEntry) => {
    const isSelected = selected.some((f) => f.ts_code === entry.ts_code)
    if (isSelected) {
      setSelected((prev) => prev.filter((f) => f.ts_code !== entry.ts_code))
    } else {
      if (selected.length >= 20) {
        alert('最多添加20只产品')
        return
      }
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
        {/* Header */}
        <div style={styles.sheetHeader}>
          <span style={styles.sheetTitle}>
            {pool ? `编辑「${pool.name}」` : step === 'name' ? '新建同业池' : `新建「${poolName}」`}
          </span>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Step 1: 输入池名称 */}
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

        {/* Step 2: 产品搜索与选择 */}
        {step === 'funds' && (
          <div style={styles.fundsStep}>
            {/* 搜索面板 */}
            <div style={styles.searchWrap}>
              <FundSearchPanel
                selected={selected}
                onToggle={handleToggle}
                onSouthernSelected={(f) => setActiveSouthern(f)}
              />
            </div>

            {/* 竞品推荐（当选中南方产品时展示） */}
            {activeSouthern && (
              <div style={styles.recommendWrap}>
                <CompetitorRecommend
                  southernFund={activeSouthern}
                  selected={selected}
                  onAdd={(entry) => handleToggle(entry)}
                />
              </div>
            )}

            {/* 已选列表摘要 */}
            {selected.length > 0 && (
              <div style={styles.selectedSummary}>
                已选 {selected.length}/20 只
                {selected.filter((f) => f.isSouthern).length > 0 && (
                  <span style={styles.southernCount}>
                    （含 {selected.filter((f) => f.isSouthern).length} 只南方）
                  </span>
                )}
              </div>
            )}

            {/* 底部操作栏 */}
            <div style={styles.footer}>
              {!pool && (
                <button style={styles.backBtn} onClick={() => setStep('name')}>返回</button>
              )}
              <button
                style={{ ...styles.saveBtn, opacity: saving ? 0.7 : 1 }}
                onClick={handleSave}
                disabled={saving}
              >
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
  overlay: {
    position: 'fixed', inset: 0,
    background: 'rgba(13,31,60,0.45)', zIndex: 200,
  },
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
  nameStep: {
    padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 12,
  },
  nameLabel: { fontSize: 13, color: '#8898aa' },
  nameInput: {
    padding: '10px 14px', fontSize: 15,
    border: '1.5px solid #c8dbff', borderRadius: 10,
    outline: 'none', color: '#0d1f3c',
  },
  nextBtn: {
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20,
    padding: '10px 0', fontSize: 14, cursor: 'pointer', fontWeight: 600,
  },
  fundsStep: {
    display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden',
  },
  searchWrap: {
    flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px 0',
  },
  recommendWrap: {
    padding: '0 16px', flexShrink: 0,
  },
  selectedSummary: {
    padding: '8px 16px', fontSize: 12, color: '#8898aa',
    borderTop: '1px solid #f0f6ff', flexShrink: 0,
  },
  southernCount: { color: '#1677ff' },
  footer: {
    padding: '10px 16px', display: 'flex', gap: 10,
    borderTop: '1px solid #f0f6ff', flexShrink: 0,
  },
  backBtn: {
    flex: 1, padding: '10px 0', fontSize: 14, cursor: 'pointer',
    border: '1.5px solid #c8dbff', borderRadius: 20,
    background: '#f0f6ff', color: '#1677ff', fontWeight: 500,
  },
  saveBtn: {
    flex: 2, padding: '10px 0', fontSize: 14, cursor: 'pointer',
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20, fontWeight: 600,
  },
}
```

- [ ] **Step 2: 全量类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -30
```

期望：无新增错误。

- [ ] **Step 3: vite 构建验证**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx vite build 2>&1 | tail -5
```

期望：`built in XXXms`（exit 0）。

- [ ] **Step 4: 手动验证（npm run dev 后在浏览器操作）**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npm run dev
```

验证清单：
1. 底部导航点击「同业」进入 PeerPage，显示空状态 + "新建同业池"按钮
2. 点击「+ 新建」，底部弹出 sheet，Step 1 输入池名称，回车或点「下一步」进入 Step 2
3. Step 2 搜索框输入关键词（如"医药"），300ms 后展示结果列表
4. 结果列表中南方产品左侧有蓝点
5. 勾选南方产品后，下方展示竞品推荐区块
6. 点击竞品推荐中的「加入」，该产品进入已选列表
7. 点击「保存」，弹窗关闭，PeerPage 显示新建的池卡片
8. 池卡片显示产品数量和南方产品数
9. 点击池卡片上的 ✕ 按钮，confirm 后删除

---

## Chunk 5: 更新 MEMORY.md

### Task 6: 更新内存文件

**Files:**
- Modify: `/Users/dyt/.claude/projects/-Users-dyt-cc-test-nanfang-pms/memory/MEMORY.md`

- [ ] **Step 1: 追加 Plan 2 记录**

追加内容：
```markdown
## 同业模块 Plan 2：池管理 UI（2026-03-28）
- **PeerPage**：池列表 + 空状态 + 新建按钮；mount 时调 loadPools + ensureFundIndex（后台构建索引）
- **PoolCard**：池卡片，显示产品数/南方数/更新时间，✕ 删除
- **FundSearchPanel**：debounce 300ms 搜索，chips 筛选，勾选南方产品时回调 onSouthernSelected
- **CompetitorRecommend**：Phase 1 本地评分（跟踪指数40+类型15+名称15=max70），Phase 2（持仓重合度30）在 Plan 3 追加
- **PoolEditModal**：两步 sheet（Step1: 命名 → Step2: 搜索选产品 + 竞品推荐）；toPoolFund() 将 FundIndexEntry 转 PeerFund
```
