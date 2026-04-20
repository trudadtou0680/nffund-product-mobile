# 同业模块 Plan 1：基础层 Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 安装依赖、建立同业模块所需的类型系统、IndexedDB 封装、PeerSlice、路由扩展，以及 sendAnalysisMessage AI 接口——为后续 UI 计划提供完整基础层。

**Architecture:** 新增 `idb` + `nanoid` 依赖；类型定义放 `src/types/peer.ts`；IndexedDB 操作封装在 `src/services/peerDb.ts`；业务逻辑放 `src/store/peerSlice.ts`（纯函数，不导入 store/index.ts）并在 `store/index.ts` 合并；路由在 `App.tsx` 扩展；AI 分析接口 `sendAnalysisMessage` 追加到 `src/services/claude.ts`。

**Tech Stack:** React 18, TypeScript, Zustand, idb@8, nanoid@3, React Router v6

**Spec:** `docs/superpowers/specs/2026-03-28-peer-module-design.md`

---

## 文件改动一览

| 操作 | 文件 | 职责 |
|------|------|------|
| 安装 | `package.json` | 新增 idb、nanoid 依赖 |
| 新建 | `src/types/peer.ts` | PeerPool、PeerFund、FundIndexEntry、CompetitorResult 等类型 |
| 新建 | `src/services/peerDb.ts` | IndexedDB CRUD（pools store + fundIndex store） |
| 新建 | `src/store/peerSlice.ts` | PeerSlice 纯函数定义 |
| 修改 | `src/store/index.ts` | 合并 PeerSlice 到 Store |
| 修改 | `src/services/claude.ts` | 追加 sendAnalysisMessage |
| 修改 | `src/App.tsx` | 新增 /peer/:poolId 和 /peer/:poolId/pk 路由 |
| 新建 | `src/pages/PeerPoolPage.tsx` | 占位页（Plan 3 实现） |
| 新建 | `src/pages/PeerPKPage.tsx` | 占位页（Plan 4 实现） |

---

## Chunk 1: 依赖安装与类型定义

### Task 1: 安装新依赖

**Files:**
- Modify: `package.json`（通过 npm install）

- [ ] **Step 1: 安装 idb 和 nanoid**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npm install idb@8 nanoid@3
```

期望输出：`added 2 packages`（或类似），无 error。

> 注意：项目 `"type": "module"`，nanoid@3 为 CJS 兼容版本，可直接 `import { nanoid } from 'nanoid'`。

- [ ] **Step 2: 验证安装**

```bash
cd /Users/dyt/cc-test/nanfang-pms && node -e "import('idb').then(m => console.log('idb ok', Object.keys(m)))"
```

期望：打印 `idb ok [ 'openDB', 'deleteDB', ... ]`，无 error。

---

### Task 2: 新建类型文件 `src/types/peer.ts`

**Files:**
- Create: `src/types/peer.ts`

- [ ] **Step 1: 创建文件，写入完整类型定义**

```typescript
// src/types/peer.ts

/** 同业池（持久化到 IndexedDB "pools" store，keyPath: 'id'） */
export interface PeerPool {
  id: string               // nanoid() 生成
  name: string             // 用户自定义名称
  funds: PeerFund[]        // 产品列表，最多 20 只
  createdAt: number        // Date.now()
  updatedAt: number
}

/** 池中的产品（冗余存储所有基础字段，避免重复 API 调用） */
export interface PeerFund {
  ts_code: string
  name: string
  management: string       // 管理人
  custodian: string        // 托管人
  fund_type: string
  benchmark: string        // 业绩比较基准
  market: 'E' | 'O'
  m_fee: number            // 管理费率
  c_fee: number            // 托管费率
  found_date: string       // 成立日期 YYYYMMDD
  isSouthern: boolean      // 是否南方基金产品
}

/**
 * 全市场基金索引条目（存入 IndexedDB "fundIndex" store，keyPath: 'ts_code'）
 * 特殊记录：ts_code='indexMeta' 用于存储构建时间戳
 */
export interface FundIndexEntry {
  ts_code: string
  name: string
  management: string
  custodian: string
  fund_type: string
  benchmark: string
  market: 'E' | 'O'
  m_fee: number
  c_fee: number
  found_date: string
}

/** 竞品推荐结果 */
export interface CompetitorResult {
  fund: FundIndexEntry
  score: number            // 综合评分 0-100
  reasons: string[]        // 推荐理由，如 ["跟踪同一指数", "持仓重合 62%（25Q3）"]
}

/** 池内产品的异步扩展数据（规模、业绩等） */
export interface PoolFundExtra {
  ts_code: string
  total_netasset: number | null   // 规模（万元）
  fd_share: number | null         // 最新份额（万份）
  ytd_ann: number | null          // 今年以来年化
  ytd_max_drawdown: number | null // 今年以来最大回撤
  nav_date: string | null         // 最新净值日期
}

/** FundSearchPanel 的筛选条件 */
export interface SearchFilters {
  fund_type?: string       // 产品类型
  management?: string      // 管理公司
  custodian?: string       // 托管人
  benchmarkKeyword?: string // 跟踪指数关键词
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | head -20
```

期望：只有预存的 2 个 ImportMeta.env 错误，无新增错误。

---

## Chunk 2: IndexedDB 封装

### Task 3: 新建 `src/services/peerDb.ts`

**Files:**
- Create: `src/services/peerDb.ts`

- [ ] **Step 1: 创建 IndexedDB 封装文件**

```typescript
// src/services/peerDb.ts
import { openDB, type IDBPDatabase } from 'idb'
import type { PeerPool, FundIndexEntry } from '../types/peer'

// 防重入：防止路由快速切换导致并发重建索引
let indexBuilding = false

// 懒初始化 DB（模块加载时不立即打开，避免 SSR 问题）
let _db: Promise<IDBPDatabase> | null = null

function getDB(): Promise<IDBPDatabase> {
  if (!_db) {
    _db = openDB('peer-module', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pools')) {
          db.createObjectStore('pools', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('fundIndex')) {
          db.createObjectStore('fundIndex', { keyPath: 'ts_code' })
        }
      },
    })
  }
  return _db
}

// ─── Pool CRUD ───────────────────────────────────────────────

export async function getAllPools(): Promise<PeerPool[]> {
  const db = await getDB()
  return db.getAll('pools')
}

export async function savePool(pool: PeerPool): Promise<void> {
  const db = await getDB()
  await db.put('pools', pool)
}

export async function deletePool(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('pools', id)
}

// ─── Fund Index ───────────────────────────────────────────────

/** 检查索引是否有效（存在且距今 < 24h） */
export async function isFundIndexValid(): Promise<boolean> {
  const db = await getDB()
  // 元数据使用特殊 ts_code='indexMeta' 存储（与 keyPath 一致）
  const meta = await db.get('fundIndex', 'indexMeta')
  if (!meta || !meta.builtAt) return false
  return Date.now() - meta.builtAt < 24 * 60 * 60 * 1000
}

/**
 * 批量写入索引（使用 Promise.all 避免 IDB 事务自动提交）
 * @param funds 全市场基金条目列表
 */
export async function buildFundIndex(funds: FundIndexEntry[]): Promise<void> {
  if (indexBuilding) return
  indexBuilding = true
  try {
    const db = await getDB()
    const tx = db.transaction('fundIndex', 'readwrite')
    await tx.store.clear()
    await Promise.all(funds.map((f) => tx.store.put(f)))
    // 写入元数据（ts_code='indexMeta'，与 keyPath 一致）
    await tx.store.put({ ts_code: 'indexMeta', builtAt: Date.now() } as unknown as FundIndexEntry)
    await tx.done
  } finally {
    indexBuilding = false
  }
}

/**
 * 本地关键词搜索（过滤掉元数据记录 ts_code='indexMeta'）
 * @param keyword 搜索关键词
 * @param filters 可选筛选条件
 */
export async function searchFundIndex(
  keyword: string,
  filters?: {
    fund_type?: string
    management?: string
    custodian?: string
    benchmarkKeyword?: string
  }
): Promise<FundIndexEntry[]> {
  const db = await getDB()
  const all = await db.getAll('fundIndex')
  const kw = keyword.toLowerCase().trim()

  return all.filter((f) => {
    // 排除元数据记录
    if (f.ts_code === 'indexMeta') return false

    // 关键词匹配（名称或代码）
    if (kw && !f.name?.toLowerCase().includes(kw) && !f.ts_code?.toLowerCase().includes(kw)) {
      return false
    }

    // 筛选条件
    if (filters?.fund_type && f.fund_type !== filters.fund_type) return false
    if (filters?.management && !f.management?.includes(filters.management)) return false
    if (filters?.custodian && !f.custodian?.includes(filters.custodian)) return false
    if (filters?.benchmarkKeyword && !f.benchmark?.includes(filters.benchmarkKeyword)) return false

    return true
  })
}

/** 获取索引中所有基金条目（不含元数据） */
export async function getAllFundIndex(): Promise<FundIndexEntry[]> {
  const db = await getDB()
  const all = await db.getAll('fundIndex')
  return all.filter((f) => f.ts_code !== 'indexMeta')
}

/** 检查索引是否正在构建中 */
export function isIndexBuilding(): boolean {
  return indexBuilding
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无输出（无新增错误）。

---

## Chunk 3: PeerSlice 与 Store 合并

### Task 4: 新建 `src/store/peerSlice.ts`

**Files:**
- Create: `src/store/peerSlice.ts`

⚠️ **重要**：此文件禁止导入 `./index`（store/index.ts），避免循环依赖。

- [ ] **Step 1: 创建 PeerSlice 纯函数文件**

```typescript
// src/store/peerSlice.ts
// ⚠️ 禁止导入 './index'（会造成循环依赖）
import { nanoid } from 'nanoid'
import { getFundList, getFundNav, getFundShare } from '../services/tushare'
import {
  getAllPools, savePool as dbSavePool, deletePool as dbDeletePool,
  isFundIndexValid, buildFundIndex, searchFundIndex as dbSearchFundIndex,
  isIndexBuilding,
} from '../services/peerDb'
import { calcYtdAnn, calcYtdMaxDrawdown } from '../utils/navCalc'
import type { PeerPool, PeerFund, FundIndexEntry, PoolFundExtra, SearchFilters } from '../types/peer'
import type { FundBasic } from '../types'

// ─── Slice 类型定义 ─────────────────────────────────────────

export interface PeerSlice {
  // 状态
  pools: PeerPool[]
  peerLoading: boolean                             // 独立 key，不与 FundsSlice.loading 冲突
  indexReady: boolean
  indexBuilding: boolean
  poolExtras: Record<string, Record<string, PoolFundExtra>>  // poolId → ts_code → extra

  // Actions
  loadPools: () => Promise<void>
  savePool: (pool: PeerPool) => Promise<void>
  deletePool: (id: string) => Promise<void>
  createPool: (name: string, funds: PeerFund[]) => Promise<PeerPool>
  updatePoolFunds: (poolId: string, funds: PeerFund[]) => Promise<void>
  ensureFundIndex: () => Promise<void>
  searchFunds: (keyword: string, filters?: SearchFilters) => Promise<FundIndexEntry[]>
  fetchPoolExtras: (poolId: string) => Promise<void>
}

// ─── 工具函数 ───────────────────────────────────────────────

/** 判断是否为南方基金产品 */
function isSouthernFund(f: FundBasic | FundIndexEntry): boolean {
  return f.management?.includes('南方基金') ?? false
}

/** 将 FundBasic 转换为 FundIndexEntry */
function toFundIndexEntry(f: FundBasic): FundIndexEntry {
  return {
    ts_code: f.ts_code,
    name: f.name,
    management: f.management ?? '',
    custodian: f.custodian ?? '',
    fund_type: f.fund_type ?? '',
    benchmark: f.benchmark ?? '',
    market: (f.market as 'E' | 'O') ?? 'E',
    m_fee: f.m_fee ?? 0,
    c_fee: f.c_fee ?? 0,
    found_date: f.found_date ?? '',
  }
}

// ─── Slice 工厂函数 ─────────────────────────────────────────

export function createPeerSlice(
  set: (partial: Partial<PeerSlice> | ((s: PeerSlice) => Partial<PeerSlice>)) => void,
  get: () => PeerSlice
): PeerSlice {
  return {
    pools: [],
    peerLoading: false,
    indexReady: false,
    indexBuilding: false,
    poolExtras: {},

    loadPools: async () => {
      set({ peerLoading: true })
      try {
        const pools = await getAllPools()
        set({ pools, peerLoading: false })
      } catch {
        set({ peerLoading: false })
      }
    },

    savePool: async (pool: PeerPool) => {
      await dbSavePool(pool)
      set((s) => ({
        pools: s.pools.some((p) => p.id === pool.id)
          ? s.pools.map((p) => (p.id === pool.id ? pool : p))
          : [...s.pools, pool],
      }))
    },

    deletePool: async (id: string) => {
      await dbDeletePool(id)
      set((s) => ({ pools: s.pools.filter((p) => p.id !== id) }))
    },

    createPool: async (name: string, funds: PeerFund[]) => {
      const pool: PeerPool = {
        id: nanoid(),
        name,
        funds,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      await dbSavePool(pool)
      set((s) => ({ pools: [...s.pools, pool] }))
      return pool
    },

    updatePoolFunds: async (poolId: string, funds: PeerFund[]) => {
      const pool = get().pools.find((p) => p.id === poolId)
      if (!pool) return
      const updated = { ...pool, funds, updatedAt: Date.now() }
      await dbSavePool(updated)
      set((s) => ({ pools: s.pools.map((p) => (p.id === poolId ? updated : p)) }))
    },

    ensureFundIndex: async () => {
      if (isIndexBuilding()) return
      const valid = await isFundIndexValid()
      if (valid) {
        set({ indexReady: true })
        return
      }
      set({ indexBuilding: true })
      try {
        const [etf, otc] = await Promise.all([
          getFundList({ market: 'E' }),
          getFundList({ market: 'O' }),
        ])
        const entries = [...etf, ...otc].map(toFundIndexEntry)
        await buildFundIndex(entries)
        set({ indexReady: true, indexBuilding: false })
      } catch {
        set({ indexBuilding: false })
      }
    },

    searchFunds: async (keyword: string, filters?: SearchFilters) => {
      return dbSearchFundIndex(keyword, filters)
    },

    fetchPoolExtras: async (poolId: string) => {
      const pool = get().pools.find((p) => p.id === poolId)
      if (!pool || pool.funds.length === 0) return

      const startOfYear = new Date().getFullYear() + '0101'
      const results = await Promise.allSettled(
        pool.funds.map(async (f) => {
          const [navList, shareList] = await Promise.all([
            getFundNav(f.ts_code, startOfYear),
            getFundShare(f.ts_code),
          ])
          const sorted = [...navList].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
          const latestShare = shareList.sort((a, b) => b.trade_date.localeCompare(a.trade_date))[0]
          const latestNav = sorted[0]

          const total_netasset = latestShare && latestNav
            ? latestShare.fd_share * latestNav.unit_nav
            : null

          return {
            ts_code: f.ts_code,
            total_netasset,
            fd_share: latestShare?.fd_share ?? null,
            ytd_ann: calcYtdAnn(navList),
            ytd_max_drawdown: calcYtdMaxDrawdown(navList),
            nav_date: sorted[0]?.nav_date ?? null,
          } satisfies PoolFundExtra
        })
      )

      const extras: Record<string, PoolFundExtra> = {}
      pool.funds.forEach((f, i) => {
        const r = results[i]
        if (r.status === 'fulfilled') {
          extras[f.ts_code] = r.value
        } else {
          extras[f.ts_code] = {
            ts_code: f.ts_code,
            total_netasset: null,
            fd_share: null,
            ytd_ann: null,
            ytd_max_drawdown: null,
            nav_date: null,
          }
        }
      })

      set((s) => ({ poolExtras: { ...s.poolExtras, [poolId]: extras } }))
    },
  }
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -30
```

期望：无新增错误（`getFundShare` 和 `getFundManagers` 导入 ok，`satisfies` 语法 TS 4.9+，当前 TS 5.5 支持）。

---

### Task 5: 将 PeerSlice 合并到 `src/store/index.ts`

**Files:**
- Modify: `src/store/index.ts`

- [ ] **Step 1: 在文件顶部（第5行之后）添加 PeerSlice 导入**

在现有 import 块末尾添加：

```typescript
import { createPeerSlice, type PeerSlice } from './peerSlice'
```

- [ ] **Step 2: 扩展 Store 类型（约第37行）**

将：
```typescript
type Store = FundsSlice & IndicesSlice & ChatSlice
```

改为：
```typescript
type Store = FundsSlice & IndicesSlice & ChatSlice & PeerSlice
```

- [ ] **Step 3: 在 `create<Store>` 的回调末尾，ChatSlice 之后，追加 PeerSlice**

找到 ChatSlice 末尾（约第 291 行）：
```typescript
  clearChat: () => set({ messages: [] }),
}))
```

改为：
```typescript
  clearChat: () => set({ messages: [] }),

  // Peer
  ...createPeerSlice(set as any, get as any),
}))
```

> `set as any` 是必要的，因为 `createPeerSlice` 的 set 签名是 `Partial<PeerSlice>`，而 Zustand 的 set 是 `Partial<Store>`，使用 `as any` 避免类型体操，与现有 slice 模式一致。

- [ ] **Step 4: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -30
```

期望：无新增错误。

---

## Chunk 4: AI 接口扩展与路由扩展

### Task 6: 追加 `sendAnalysisMessage` 到 `src/services/claude.ts`

**Files:**
- Modify: `src/services/claude.ts`（在文件末尾追加）

- [ ] **Step 1: 在文件末尾追加新函数**

```typescript
/**
 * 同业分析专用 AI 接口（无 Tushare 工具注入，无流式，同步返回文本）
 * 与 sendMessage 完全独立，避免工具调用污染
 */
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
        {
          role: 'system',
          content: '你是南方基金产品管理系统的专业分析助手，请用简洁专业的中文回答，不超过200字。',
        },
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

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta" | head -20
```

期望：无新增错误。

---

### Task 7: 新增占位页并扩展路由

**Files:**
- Create: `src/pages/PeerPoolPage.tsx`（占位，Plan 3 完整实现）
- Create: `src/pages/PeerPKPage.tsx`（占位，Plan 4 完整实现）
- Modify: `src/App.tsx`（新增两条路由）

- [ ] **Step 1: 创建 PeerPoolPage 占位页**

```typescript
// src/pages/PeerPoolPage.tsx
export default function PeerPoolPage() {
  return (
    <div style={{ padding: 24, color: '#8898aa', textAlign: 'center' }}>
      同业池详情页（开发中）
    </div>
  )
}
```

- [ ] **Step 2: 创建 PeerPKPage 占位页**

```typescript
// src/pages/PeerPKPage.tsx
export default function PeerPKPage() {
  return (
    <div style={{ padding: 24, color: '#8898aa', textAlign: 'center' }}>
      产品 PK 页（开发中）
    </div>
  )
}
```

- [ ] **Step 3: 在 `App.tsx` 中新增路由和 import**

在现有 import 块（第1-5行）末尾追加：
```typescript
import PeerPoolPage from './pages/PeerPoolPage'
import PeerPKPage from './pages/PeerPKPage'
```

在 `<Routes>` 内（第54行 `/peer` 路由之后）追加：
```tsx
<Route path="/peer/:poolId" element={<PeerPoolPage />} />
<Route path="/peer/:poolId/pk" element={<PeerPKPage />} />
```

- [ ] **Step 4: 验证类型检查并确认打包无错误**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | grep -v "ImportMeta"
```

期望：无输出（零新增错误）。

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx vite build 2>&1 | tail -5
```

期望：`built in XXXms`（exit 0）。

---

## Chunk 5: 更新 MEMORY.md

### Task 8: 更新内存文件

**Files:**
- Modify: `/Users/dyt/.claude/projects/-Users-dyt-cc-test-nanfang-pms/memory/MEMORY.md`

- [ ] **Step 1: 在 MEMORY.md 末尾追加同业模块基础层记录**

追加内容：
```markdown
## 同业模块基础层（2026-03-28）
- **`src/types/peer.ts`**：PeerPool、PeerFund、FundIndexEntry、CompetitorResult、PoolFundExtra、SearchFilters 类型
- **`src/services/peerDb.ts`**：IndexedDB 封装（idb@8），stores: pools（keyPath:id）+ fundIndex（keyPath:ts_code）
  - 元数据记录 ts_code='indexMeta' 存在 fundIndex store 中（与 keyPath 一致）
  - buildFundIndex 使用 Promise.all 批量写入，防 IDB 事务自动提交
  - 模块级 indexBuilding flag 防重入
- **`src/store/peerSlice.ts`**：PeerSlice 纯函数（禁止导入 store/index.ts），在 store/index.ts 以 `...createPeerSlice(set as any, get as any)` 合并
- **`src/services/claude.ts`**：新增 `sendAnalysisMessage(prompt)`，无工具注入、无流式，同业 AI 分析专用
- **路由**：/peer/:poolId（PeerPoolPage）和 /peer/:poolId/pk（PeerPKPage）已注册
- **新依赖**：idb@8、nanoid@3
```
