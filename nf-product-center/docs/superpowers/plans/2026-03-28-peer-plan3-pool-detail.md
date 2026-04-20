# 同业模块 Plan 3：同业池详情页 Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现同业池详情页（PeerPoolPage），包含南方产品重点展示、多维对比表格、池内筛选、AI 分析区块，以及「发起 PK」入口。

**Architecture:** 替换 PeerPoolPage 占位页；从 URL params 读取 poolId，从 PeerSlice 获取池数据并触发 fetchPoolExtras；南方产品有独立高亮卡片区；PeerCompareTable 固定左侧指标列 + 横滑右侧产品列；PeerAIAnalysis 调用 sendAnalysisMessage；底部固定「发起 PK」按钮弹出多选弹窗。

**Tech Stack:** React 18, TypeScript, Zustand (PeerSlice), React Router v6，所有样式为 inline CSSProperties

**前置条件：** Plan 1 + Plan 2 已完成

**Spec:** `docs/superpowers/specs/2026-03-28-peer-module-design.md`

---

## 文件改动一览

| 操作 | 文件 | 职责 |
|------|------|------|
| 修改 | `src/pages/PeerPoolPage.tsx` | 完整实现（替换占位） |
| 新建 | `src/components/peer/PeerCompareTable.tsx` | 多维对比表格（固定左列 + 横滑右列） |
| 新建 | `src/components/peer/PeerAIAnalysis.tsx` | AI 分析区块（调 sendAnalysisMessage） |

---

## Chunk 1: PeerCompareTable 多维对比表格

### Task 1: 新建 `src/components/peer/PeerCompareTable.tsx`

**Files:**
- Create: `src/components/peer/PeerCompareTable.tsx`

- [ ] **Step 1: 创建多维对比表格组件**

```tsx
// src/components/peer/PeerCompareTable.tsx
import type { PeerFund, PoolFundExtra } from '../../types/peer'

interface Props {
  funds: PeerFund[]
  extras: Record<string, PoolFundExtra>  // ts_code → extra
}

/** 格式化规模：万元 → 亿/万 */
function fmtScale(val: number | null | undefined): string {
  if (val == null) return '-'
  if (val >= 10000) return (val / 10000).toFixed(2) + '亿'
  return val.toFixed(0) + '万'
}

/** 格式化百分比 */
function fmtPct(val: number | null | undefined, digits = 2): string {
  if (val == null) return '-'
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toFixed(digits)}%`
}

/** 格式化费率 */
function fmtFee(val: number | null | undefined): string {
  if (val == null) return '-'
  return `${val.toFixed(2)}%`
}

/** 格式化日期 YYYYMMDD → YYYY/MM/DD */
function fmtDate(val: string | null | undefined): string {
  if (!val || val.length < 8) return '-'
  return `${val.slice(0, 4)}/${val.slice(4, 6)}/${val.slice(6, 8)}`
}

/** 单元格颜色（涨跌） */
function pctColor(val: number | null | undefined): string {
  if (val == null) return '#0d1f3c'
  if (val > 0) return '#f04040'
  if (val < 0) return '#12b76a'
  return '#0d1f3c'
}

const ROWS: { label: string; key: string }[] = [
  { label: '规模', key: 'scale' },
  { label: '份额(亿份)', key: 'share' },
  { label: '今年以来', key: 'ytd_ann' },
  { label: '最大回撤', key: 'ytd_max_drawdown' },
  { label: '跟踪误差', key: 'tracking_error' },
  { label: '管理费率', key: 'm_fee' },
  { label: '成立日期', key: 'found_date' },
]

function getCellValue(key: string, fund: PeerFund, extra: PoolFundExtra | undefined): string {
  switch (key) {
    case 'scale': return fmtScale(extra?.total_netasset)
    case 'share': return extra?.fd_share != null ? (extra.fd_share / 10000).toFixed(2) : '-'
    case 'ytd_ann': return fmtPct(extra?.ytd_ann)
    case 'ytd_max_drawdown': return extra?.ytd_max_drawdown != null ? `${extra.ytd_max_drawdown.toFixed(2)}%` : '-'
    case 'tracking_error': return '-'  // 留占位
    case 'm_fee': return fmtFee(fund.m_fee)
    case 'found_date': return fmtDate(fund.found_date)
    default: return '-'
  }
}

function getCellColor(key: string, extra: PoolFundExtra | undefined): string {
  switch (key) {
    case 'ytd_ann': return pctColor(extra?.ytd_ann)
    case 'ytd_max_drawdown': return extra?.ytd_max_drawdown != null ? '#f04040' : '#0d1f3c'
    default: return '#0d1f3c'
  }
}

const COL_W = 90   // 每个产品列宽（px）
const LABEL_W = 72 // 左侧指标列宽（px）

export default function PeerCompareTable({ funds, extras }: Props) {
  if (funds.length === 0) return null

  return (
    <div style={styles.wrap}>
      <div style={styles.tableWrap}>
        {/* 固定左列：指标名 */}
        <div style={styles.labelCol}>
          {/* 表头占位 */}
          <div style={styles.labelHeader} />
          {ROWS.map((row) => (
            <div key={row.key} style={styles.labelCell}>{row.label}</div>
          ))}
        </div>

        {/* 横滑右侧：产品列 */}
        <div style={styles.scrollArea}>
          {funds.map((fund) => {
            const extra = extras[fund.ts_code]
            const isSouthern = fund.isSouthern
            return (
              <div key={fund.ts_code} style={styles.dataCol}>
                {/* 列头：基金名 */}
                <div style={{ ...styles.colHeader, ...(isSouthern ? styles.colHeaderSouthern : {}) }}>
                  <div style={styles.colName} title={fund.name}>
                    {isSouthern && <span style={styles.southernDot} />}
                    {fund.name.length > 8 ? fund.name.slice(0, 8) + '…' : fund.name}
                  </div>
                </div>
                {/* 数据行 */}
                {ROWS.map((row) => (
                  <div
                    key={row.key}
                    style={{
                      ...styles.dataCell,
                      color: getCellColor(row.key, extra),
                      background: isSouthern ? '#f4f8ff' : '#fff',
                    }}
                  >
                    {getCellValue(row.key, fund, extra)}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    overflow: 'hidden',
  },
  tableWrap: {
    display: 'flex',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
  },
  labelCol: {
    width: LABEL_W, minWidth: LABEL_W, flexShrink: 0,
    borderRight: '1px solid #e8f0fe',
    background: '#f8fbff',
  },
  labelHeader: { height: 44, borderBottom: '1px solid #e8f0fe' },
  labelCell: {
    height: 36, display: 'flex', alignItems: 'center',
    padding: '0 8px', fontSize: 11, color: '#8898aa',
    borderBottom: '1px solid #f0f6ff',
  },
  scrollArea: { display: 'flex', flex: 1 },
  dataCol: { width: COL_W, minWidth: COL_W, flexShrink: 0 },
  colHeader: {
    height: 44, display: 'flex', alignItems: 'center',
    padding: '0 6px', borderBottom: '1px solid #e8f0fe',
    background: '#f8fbff',
  },
  colHeaderSouthern: { background: '#e8f4ff', borderTop: '2px solid #1677ff' },
  colName: {
    fontSize: 11, color: '#0d1f3c', fontWeight: 600,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
    display: 'flex', alignItems: 'center', gap: 3,
  },
  southernDot: {
    width: 5, height: 5, borderRadius: '50%',
    background: '#1677ff', flexShrink: 0, display: 'inline-block',
  },
  dataCell: {
    height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, fontFamily: "'DM Mono', monospace",
    borderBottom: '1px solid #f0f6ff',
  },
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

## Chunk 2: PeerAIAnalysis AI 分析区块

### Task 2: 新建 `src/components/peer/PeerAIAnalysis.tsx`

**Files:**
- Create: `src/components/peer/PeerAIAnalysis.tsx`

- [ ] **Step 1: 创建 AI 分析组件**

```tsx
// src/components/peer/PeerAIAnalysis.tsx
import { useState } from 'react'
import { sendAnalysisMessage } from '../../services/claude'
import type { PeerFund, PoolFundExtra } from '../../types/peer'

interface Props {
  poolName: string
  funds: PeerFund[]
  extras: Record<string, PoolFundExtra>
}

function buildPrompt(poolName: string, funds: PeerFund[], extras: Record<string, PoolFundExtra>): string {
  const southernFunds = funds.filter((f) => f.isSouthern)
  const otherFunds = funds.filter((f) => !f.isSouthern)

  const fundSummary = (f: PeerFund) => {
    const e = extras[f.ts_code]
    const scale = e?.total_netasset != null
      ? `规模${(e.total_netasset / 10000).toFixed(2)}亿`
      : ''
    const ytd = e?.ytd_ann != null ? `今年以来${e.ytd_ann > 0 ? '+' : ''}${e.ytd_ann.toFixed(2)}%` : ''
    const dd = e?.ytd_max_drawdown != null ? `最大回撤${e.ytd_max_drawdown.toFixed(2)}%` : ''
    return `${f.name}（${[scale, ytd, dd].filter(Boolean).join('，')}）`
  }

  let prompt = `同业池「${poolName}」包含以下产品：\n`
  if (southernFunds.length > 0) {
    prompt += `\n【南方基金产品】\n${southernFunds.map(fundSummary).join('\n')}\n`
  }
  if (otherFunds.length > 0) {
    prompt += `\n【同业产品】\n${otherFunds.map(fundSummary).join('\n')}\n`
  }

  if (southernFunds.length > 0) {
    prompt += '\n请用150字以内分析各产品表现，重点评价南方基金产品的竞争优势和不足，给出客观专业的结论。'
  } else {
    prompt += '\n请用150字以内对以上产品进行客观对比分析，指出各产品的优劣势。'
  }

  return prompt
}

export default function PeerAIAnalysis({ poolName, funds, extras }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleExpand = async () => {
    if (expanded) { setExpanded(false); return }
    setExpanded(true)
    if (result) return  // 已有缓存，不重复调用

    setLoading(true)
    setError(null)
    try {
      const prompt = buildPrompt(poolName, funds, extras)
      const text = await sendAnalysisMessage(prompt)
      setResult(text)
    } catch (e) {
      setError('AI 分析生成失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={styles.wrap}>
      <button style={styles.trigger} onClick={handleExpand}>
        <span style={styles.triggerIcon}>◎</span>
        <span style={styles.triggerText}>AI 智能分析</span>
        {funds.filter((f) => f.isSouthern).length > 0 && (
          <span style={styles.southernHint}>以南方产品为主视角</span>
        )}
        <span style={styles.arrow}>{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div style={styles.content}>
          {loading && (
            <div style={styles.loading}>
              <span style={styles.loadingDot} />
              AI 分析生成中...
            </div>
          )}
          {error && <div style={styles.error}>{error}</div>}
          {result && <div style={styles.result}>{result}</div>}
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    overflow: 'hidden',
  },
  trigger: {
    width: '100%', display: 'flex', alignItems: 'center', gap: 6,
    padding: '12px 14px', background: 'none', border: 'none',
    cursor: 'pointer', textAlign: 'left' as const,
  },
  triggerIcon: { fontSize: 16, color: '#1677ff' },
  triggerText: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', flex: 1 },
  southernHint: {
    fontSize: 11, color: '#1677ff',
    background: '#e8f4ff', padding: '2px 7px', borderRadius: 10,
  },
  arrow: { fontSize: 11, color: '#8898aa' },
  content: { padding: '0 14px 14px', borderTop: '1px solid #f0f6ff' },
  loading: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '12px 0', color: '#8898aa', fontSize: 13,
  },
  loadingDot: {
    width: 8, height: 8, borderRadius: '50%',
    background: '#1677ff', animation: 'pulse 1s infinite',
  },
  error: { padding: '12px 0', fontSize: 13, color: '#f04040' },
  result: {
    paddingTop: 12, fontSize: 13, color: '#0d1f3c',
    lineHeight: 1.7, whiteSpace: 'pre-wrap' as const,
  },
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

## Chunk 3: PeerPoolPage 完整实现

### Task 3: 完整实现 `src/pages/PeerPoolPage.tsx`

**Files:**
- Modify: `src/pages/PeerPoolPage.tsx`

- [ ] **Step 0: 确认 sendAnalysisMessage 已存在**

```bash
grep -n "sendAnalysisMessage" /Users/dyt/cc-test/nanfang-pms/src/services/claude.ts
```

期望：有输出（Plan 2 Task 6 应已添加该函数）。若无输出，在 `src/services/claude.ts` 末尾追加以下函数后再继续：

```typescript
export async function sendAnalysisMessage(prompt: string): Promise<string> {
  const res = await fetch('/bailian/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: '你是南方基金产品管理系统的专业分析助手，请用简洁专业的中文回答，不超过200字。' },
        { role: 'user', content: prompt },
      ],
    }),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`百炼 API error: ${res.status} ${err}`)
  }
  const data = await res.json()
  return (data.choices?.[0]?.message?.content as string) ?? ''
}
```

- [ ] **Step 1: 完整替换文件内容**

```tsx
// src/pages/PeerPoolPage.tsx
import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import PeerCompareTable from '../components/peer/PeerCompareTable'
import PeerAIAnalysis from '../components/peer/PeerAIAnalysis'
import PoolEditModal from '../components/peer/PoolEditModal'
import type { PeerFund, PeerPool, PoolFundExtra } from '../types/peer'

const FILTER_TYPES = ['全部', '股票型', '混合型', '债券型', '货币型']

export default function PeerPoolPage() {
  const { poolId } = useParams<{ poolId: string }>()
  const navigate = useNavigate()
  const { pools, peerLoading, loadPools, fetchPoolExtras, poolExtras } = useStore()

  const [filterType, setFilterType] = useState('全部')
  const [editOpen, setEditOpen] = useState(false)
  const [pkModalOpen, setPkModalOpen] = useState(false)
  const [pkSelected, setPkSelected] = useState<string[]>([])

  const pool: PeerPool | undefined = pools.find((p) => p.id === poolId)
  const extras = poolExtras[poolId ?? ''] ?? {}

  // 首次进入：加载池列表 + 拉取扩展数据
  useEffect(() => {
    if (!pools.length) loadPools()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (pool && poolId) fetchPoolExtras(poolId)
  }, [pool?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // 筛选后的产品列表
  const filteredFunds = useMemo(() => {
    if (!pool) return []
    if (filterType === '全部') return pool.funds
    return pool.funds.filter((f) => f.fund_type === filterType)
  }, [pool, filterType])

  const southernFunds = filteredFunds.filter((f) => f.isSouthern)
  const otherFunds = filteredFunds.filter((f) => !f.isSouthern)

  const handleStartPK = () => {
    const candidates = filteredFunds.map((f) => f.ts_code)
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
      {/* 顶部标题 */}
      <div style={styles.header}>
        <button style={styles.backArrow} onClick={() => navigate('/peer')}>‹</button>
        <div style={styles.headerTitle}>{pool.name}</div>
        <button style={styles.editBtn} onClick={() => setEditOpen(true)}>编辑</button>
      </div>

      {/* 南方产品重点展示区 */}
      {southernFunds.length > 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>
            <span style={styles.sectionBar} />
            南方基金产品
          </div>
          <div style={styles.southernScroll}>
            {southernFunds.map((f) => (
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

      {/* 筛选 chips */}
      <div style={styles.filterRow}>
        {FILTER_TYPES.map((t) => (
          <button
            key={t}
            style={{ ...styles.filterChip, ...(filterType === t ? styles.filterChipActive : {}) }}
            onClick={() => setFilterType(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {/* 多维对比表格 */}
      <div style={styles.section}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionBar} />
          对比数据
        </div>
        <PeerCompareTable funds={filteredFunds} extras={extras} />
      </div>

      {/* AI 分析 */}
      <PeerAIAnalysis poolName={pool.name} funds={pool.funds} extras={extras} />

      {/* 底部 PK 按钮 */}
      <div style={styles.pkFooter}>
        <button style={styles.pkBtn} onClick={handleStartPK}>
          发起产品 PK（最多4只）
        </button>
      </div>

      {/* 编辑弹窗 */}
      {editOpen && (
        <PoolEditModal
          pool={pool}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); loadPools() }}
        />
      )}

      {/* PK 多选弹窗 */}
      {pkModalOpen && (
        <>
          <div style={styles.overlay} onClick={() => setPkModalOpen(false)} />
          <div style={styles.pkSheet}>
            <div style={styles.pkHeader}>
              <span style={styles.pkTitle}>选择参与 PK 的产品（{pkSelected.length}/4）</span>
              <button style={styles.pkClose} onClick={() => setPkModalOpen(false)}>✕</button>
            </div>
            <div style={styles.pkList}>
              {filteredFunds.map((f) => {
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
              <button style={styles.pkConfirmBtn} onClick={handlePKConfirm}>
                开始 PK
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** 南方产品高亮卡片 */
function SouthernCard({
  fund, extra, onClick
}: { fund: PeerFund; extra: PoolFundExtra | undefined; onClick: () => void }) {
  return (
    <div style={scStyles.card} onClick={onClick}>
      <div style={scStyles.name}>{fund.name}</div>
      <div style={scStyles.row}>
        <div style={scStyles.item}>
          <div style={scStyles.val}>
            {extra?.total_netasset != null
              ? (extra.total_netasset / 10000).toFixed(2) + '亿'
              : '-'}
          </div>
          <div style={scStyles.label}>规模</div>
        </div>
        <div style={scStyles.divider} />
        <div style={scStyles.item}>
          <div style={{
            ...scStyles.val,
            color: extra?.ytd_ann != null ? (extra.ytd_ann > 0 ? '#f04040' : '#12b76a') : '#0d1f3c'
          }}>
            {extra?.ytd_ann != null
              ? `${extra.ytd_ann > 0 ? '+' : ''}${extra.ytd_ann.toFixed(2)}%`
              : '-'}
          </div>
          <div style={scStyles.label}>今年以来</div>
        </div>
        <div style={scStyles.divider} />
        <div style={scStyles.item}>
          <div style={{ ...scStyles.val, color: '#f04040' }}>
            {extra?.ytd_max_drawdown != null
              ? `${extra.ytd_max_drawdown.toFixed(2)}%`
              : '-'}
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
    padding: '10px 12px', minWidth: 200, flexShrink: 0,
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
  backBtn: {
    marginTop: 12, padding: '6px 20px', background: '#f0f6ff',
    border: '1px solid #c8dbff', borderRadius: 16, color: '#1677ff',
    fontSize: 13, cursor: 'pointer',
  },
  header: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    margin: '-12px -16px 0', padding: '12px 16px',
  },
  backArrow: {
    background: 'none', border: 'none', color: '#fff',
    fontSize: 24, cursor: 'pointer', lineHeight: 1, padding: '0 4px',
  },
  headerTitle: { flex: 1, fontSize: 15, fontWeight: 700, color: '#fff' },
  editBtn: {
    background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: 12,
    padding: '4px 12px', fontSize: 13, color: '#fff', cursor: 'pointer',
  },
  section: { display: 'flex', flexDirection: 'column', gap: 8 },
  sectionTitle: {
    fontSize: 14, fontWeight: 700, color: '#0d1f3c',
    display: 'flex', alignItems: 'center', gap: 6,
  },
  sectionBar: {
    display: 'inline-block', width: 3, height: 13,
    background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2,
  },
  southernScroll: {
    display: 'flex', gap: 10, overflowX: 'auto',
    WebkitOverflowScrolling: 'touch', paddingBottom: 4,
  },
  filterRow: {
    display: 'flex', gap: 6, overflowX: 'auto',
    WebkitOverflowScrolling: 'touch', paddingBottom: 2,
  },
  filterChip: {
    flexShrink: 0, padding: '4px 12px', fontSize: 12,
    border: '1px solid #c8dbff', borderRadius: 14,
    background: '#f0f6ff', color: '#1677ff', cursor: 'pointer',
  },
  filterChipActive: {
    background: '#1677ff', color: '#fff', border: '1px solid #1677ff',
  },
  pkFooter: {
    position: 'fixed', bottom: 56, left: 0, right: 0,
    maxWidth: 375, margin: '0 auto',
    padding: '10px 16px', background: '#fff',
    borderTop: '1px solid #e8f0fe',
    boxShadow: '0 -2px 12px rgba(22,119,255,0.06)',
  },
  pkBtn: {
    width: '100%', padding: '11px 0', fontSize: 14, fontWeight: 600,
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20, cursor: 'pointer',
  },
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
  pkClose: {
    background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%',
    width: 26, height: 26, fontSize: 13, color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  pkList: { flex: 1, overflowY: 'auto', padding: '0 16px' },
  pkItem: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '11px 0', borderBottom: '1px solid #f0f6ff', cursor: 'pointer',
  },
  pkItemChecked: { background: '#f4f8ff', borderRadius: 8, padding: '11px 8px' },
  pkFundName: {
    fontSize: 13, color: '#0d1f3c', flex: 1, marginRight: 10,
    display: 'flex', alignItems: 'center', gap: 5,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
  },
  southernDot: {
    width: 6, height: 6, borderRadius: '50%',
    background: '#1677ff', flexShrink: 0, display: 'inline-block',
  },
  pkCheck: {
    width: 20, height: 20, borderRadius: '50%',
    border: '1.5px solid #c8dbff', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, color: '#fff',
  },
  pkCheckActive: { background: '#1677ff', border: '1.5px solid #1677ff' },
  pkFooterRow: { padding: '10px 16px', borderTop: '1px solid #f0f6ff' },
  pkConfirmBtn: {
    width: '100%', padding: '11px 0', fontSize: 14, fontWeight: 600,
    background: 'linear-gradient(135deg, #1677ff, #0ea5e9)',
    color: '#fff', border: 'none', borderRadius: 20, cursor: 'pointer',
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

- [ ] **Step 4: 手动验证**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npm run dev
```

验证清单：
1. 从同业池列表点击池卡片，进入详情页，顶部渐变蓝 header 显示池名
2. 若池中有南方产品，顶部显示南方产品高亮卡片（蓝色左边框），显示规模/业绩/回撤
3. 筛选 chips 可点击，切换后表格内容刷新
4. 多维对比表格：左侧固定指标列，右侧横滑，南方产品列有蓝色顶部边框 + 浅蓝背景
5. AI 分析区块默认折叠，点击展开触发 API 调用，显示"AI 分析生成中..."，成功后显示文本
6. 「发起产品 PK」按钮固定在底部，点击弹出多选弹窗，最多选4只，点「开始 PK」跳转

---

## Chunk 4: 更新 MEMORY.md

### Task 4: 更新内存文件

**Files:**
- Modify: `/Users/dyt/.claude/projects/-Users-dyt-cc-test-nanfang-pms/memory/MEMORY.md`

- [ ] **Step 1: 追加 Plan 3 记录**

追加内容：
```markdown
## 同业模块 Plan 3：池详情页（2026-03-28）
- **PeerCompareTable**：固定左侧指标列(72px) + 横滑右侧产品列(90px/列)，南方产品列有蓝色顶部边框+浅蓝背景
  - 跟踪误差列显示"-"占位（计算复杂，未实现）
- **PeerAIAnalysis**：折叠展开，调 sendAnalysisMessage，结果缓存在组件 state（不重复调用）
- **PeerPoolPage**：
  - header margin 负值突破 App.tsx main 的 padding，实现全宽渐变头
  - pkFooter position:fixed bottom:56（56=NAVBAR_H），避免被底部 Tab 遮挡
  - SouthernCard 内嵌组件，需在文件末尾 `import type { PoolFundExtra }` 补充（TypeScript 要求）
```
