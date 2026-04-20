# 同业模块设计文档

**日期：** 2026-03-28
**范围：** /peer 路由下的完整同业对比功能

---

## 背景

当前 `/peer` 是占位页。本次将其替换为完整的同业池管理系统，支持用户维护自定义竞品池、智能推荐竞品、多维度数据对比、AI 分析、以及最多4只产品的横滑 PK 页。

---

## 路由结构

```
/peer                    → PeerPage（同业池列表 + 创建入口）
/peer/:poolId            → PeerPoolPage（单个同业池详情）
/peer/:poolId/pk         → PeerPKPage（产品 PK，最多4只，横滑）
```

在 `App.tsx` 中新增两条路由，底部导航 Tab 不变。

---

## 数据模型

```ts
// src/types/peer.ts

// IndexedDB: store "pools"
interface PeerPool {
  id: string               // nanoid() 生成（nanoid v3，CJS 兼容）
  name: string             // 用户自定义名称
  funds: PeerFund[]        // 产品列表，最多 20 只
  createdAt: number        // timestamp
  updatedAt: number
}

// 池中的产品（冗余存储所有需要显示的基础字段，避免重复 API 调用）
interface PeerFund {
  ts_code: string
  name: string
  management: string       // 管理人
  custodian: string        // 托管人（PK页①和筛选需要）
  fund_type: string
  benchmark: string        // 业绩比较基准
  market: 'E' | 'O'
  m_fee: number            // 管理费率（PK页⑤需要）
  c_fee: number            // 托管费率
  found_date: string       // 成立日期（PK页①和对比表需要）
  isSouthern: boolean      // 是否南方基金产品
}

// IndexedDB: store "fundIndex"，单条元数据 key="indexMeta" 记录构建时间
interface FundIndexEntry {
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

// IndexedDB: store "fundIndex"，特殊 key="indexMeta"（使用 ts_code 字段存储，与 keyPath 一致）
interface FundIndexMeta {
  ts_code: 'indexMeta'     // keyPath 字段，值固定为 'indexMeta'
  builtAt: number          // 构建时间戳，24h 后视为过期
}

// 竞品推荐结果
interface CompetitorResult {
  fund: FundIndexEntry
  score: number            // 综合评分 0-100
  reasons: string[]        // 推荐理由标签，如 ["跟踪同一指数", "持仓重合 62%（25Q3）"]
}
```

---

## 子系统 1：同业池管理（PeerPage）

### 页面结构

- **顶部 Header**：渐变蓝背景，标题"同业池"，右侧"+ 新建"按钮
- **池卡片列表**：每张卡片显示：
  - 池名称（粗体）
  - 产品数量 + 含南方产品数（如"6只产品 · 2只南方"）
  - 最后更新时间
  - 右侧箭头进入详情
- **空状态**：未创建池时显示引导文字 + 新建按钮

### 新建/编辑池弹窗（PoolEditModal）

底部 sheet 弹窗，分两步：

**Step 1：输入池名称**
- 文本输入框（placeholder："如：沪深300 ETF 同业"）
- 确认后进入 Step 2

**Step 2：产品搜索与选择**
- 搜索框（输入 debounce 300ms）
- 筛选条件行（横向滚动 chips）：产品类型 / 管理公司 / 托管人 / 跟踪指数
- 搜索结果列表（每行：基金名称 + 代码 + 管理人 + 类型，右侧勾选）
- 已选产品区（底部折叠展示，最多20只）
- **若选中南方产品**：自动展开竞品推荐面板（CompetitorRecommend）
- 底部"保存"按钮

> 基金经理筛选因需要对每只基金单独调 `fund_manager` 接口，暂不在搜索面板实现，留作后续增强。

### 全市场搜索策略（A+B 共存）

`fund_basic` 接口不支持关键词搜索，因此「实时搜索」实质上是「实时构建索引 + 本地过滤」：

```
用户进入同业页（PeerPage mount）
  → 后台异步检查 IndexedDB "indexMeta"
      若 builtAt 不存在或距今 > 24h → 触发索引构建（见下）
      否则 → 索引可用，跳过构建

用户打开搜索框并输入关键词（debounce 300ms）
  → 读取 IndexedDB fundIndex，本地过滤（name/ts_code contains keyword）
  → 若 IndexedDB 为空（索引仍在构建中）→ 提示"数据加载中，稍候搜索"

索引构建流程（后台，不阻塞 UI）：
  1. 并发调 getFundList({market:'E'}) + getFundList({market:'O'})
  2. 合并结果，写入 IndexedDB fundIndex store（覆盖式 putAll）
  3. 写入 indexMeta { key:'indexMeta', builtAt: Date.now() }
  4. 更新 PeerSlice 中 indexReady: true
```

**防重入**：`peerDb.ts` 模块级变量 `let indexBuilding = false`，构建前检查，构建完成后重置，防止路由切换导致的并发重建。

---

## 子系统 2：智能竞品推荐（CompetitorRecommend）

### 触发时机

用户在搜索面板中勾选一只**南方基金**产品时展开推荐面板。

### 评分算法（两阶段）

**阶段 1：本地即时计算（无 API，毫秒级）**

| 维度 | 最高分 | 计算逻辑 |
|------|--------|---------|
| 跟踪指数相同 | 40 | `benchmark` 字段包含相同指数名称关键词 |
| 基金类型相同 | 15 | `fund_type` 完全一致得15分，同大类得8分 |
| 名称关键词重合 | 15 | 提取南方产品名称关键词，命中数/总词数 × 15 |

阶段1完成后立即展示初步推荐列表（最多8条，排除已在池中的产品）。

**阶段 2：持仓重合度补充评分（异步，调 fund_portfolio）**

| 维度 | 最高分 | 计算逻辑 |
|------|--------|---------|
| 持仓重合度 | 30 | 取两只基金最新季报持仓，计算重合个股占比 × 30 |

- 仅对阶段1得分 ≥ 30 的候选基金触发，避免无意义 API 调用
- `reasons` 标签格式：`"持仓重合 62%（25Q3）"`，必须包含季报期以明确数据时效性
- 阶段2完成后重排列表，UI 自动更新

### AI 竞品说明（可选展开）

- 点击"AI分析"展开，触发一次性百炼 API 调用
- 使用新增的 `sendAnalysisMessage` 函数（见下文），而非 `sendMessage`
- 内容：将南方产品信息 + top5 推荐产品信息作为 prompt，请 AI 生成竞品分析说明（~150字）
- 结果缓存在组件 state，不重复调用

---

## AI 接口扩展：`sendAnalysisMessage`

`src/services/claude.ts` 中现有 `sendMessage` 函数包含 Tushare 工具注入和 Chat 专用 system prompt，**不适合**同业分析场景。

新增导出函数：

```ts
// src/services/claude.ts 新增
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
      // 无 tools，无 tool_choice，无 stream（同步返回）
    }),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`百炼 API error: ${res.status} ${err}`)
  }
  const data = await res.json()
  return data.choices[0]?.message?.content ?? ''
}
```

> 注：同业 AI 分析不使用流式输出（SSE），同步 JSON 返回即可，UI 用加载态代替打字机效果。

---

## 子系统 3：同业池详情页（PeerPoolPage）

### 页面结构

```
[Header: 渐变蓝，池名称 + 编辑/删除入口]
[南方产品重点展示区] ← 仅当池中有南方产品时显示
[筛选 chips（产品类型/公司/托管人）]
[多维对比表格 PeerCompareTable]
[AI 分析区块（点击展开）]
[底部固定：发起 PK 按钮]
```

### 南方产品重点展示区

若池中含南方产品：
- 蓝色渐变左边框卡片（`border-left: 4px solid #1677ff`）
- 显示：名称、规模（异步加载）、今年以来业绩（异步加载）、最大回撤（异步加载）
- 多只南方产品时横向滚动

### 多维对比表格（PeerCompareTable）

固定左侧指标列 + 横向滚动右侧产品列，南方产品列头部加蓝色高亮条（`background: #e8f4ff`）。

| 指标行 | 数据来源 | 说明 |
|--------|---------|------|
| 规模（亿） | `fund_share` × `unit_nav` ÷ 10000 | 懒加载 |
| 份额（亿份） | `fund_share` ÷ 10000 | 懒加载 |
| 今年以来业绩 | `calcYtdAnn(navList)` | 懒加载 |
| 最大回撤 | `calcYtdMaxDrawdown(navList)` | 懒加载 |
| 管理费率 | `PeerFund.m_fee`（已存储）| 即时 |
| 成立日期 | `PeerFund.found_date`（已存储）| 即时 |

> 跟踪误差（净值与基准指数日收益率标准差）需要指数日线数据对齐，实现复杂，本次留占位行显示"-"。

数据懒加载：进入详情页时并发拉取所有产品的 nav + share 数据，存入 PeerSlice 的 `poolExtras` map。

### AI 分析区块（PeerAIAnalysis）

折叠默认收起，点击展开触发 `sendAnalysisMessage`：

```
Prompt 模板：
"以下是同业池「{poolName}」中的产品数据：
{产品名称、规模、今年以来业绩、最大回撤列表}
{若有南方产品：}南方基金产品：{重点数据}
请用150字以内分析各产品表现，重点评价南方基金产品的竞争优势和不足。
{若无南方产品：}请对以上产品进行客观的150字对比分析。"
```

- 结果缓存在组件 state，页面存活期间不重复调用
- 加载态：显示"AI分析生成中..."

### 发起 PK

底部固定按钮"发起产品 PK"→ 弹出多选弹窗（最多选4只，已选高亮）→ 跳转 `/peer/:poolId/pk?codes=xxx,xxx`

---

## 子系统 4：产品 PK 页（PeerPKPage）

### 布局说明

PK 页采用**模块区分型布局**，而非纯列布局：

- **图表模块**（②业绩走势、③风险控制）：全页宽展示，多产品数据叠加在同一图表内
- **文字对比模块**（①基本信息、④持仓、⑤费率、⑥分红）：横向滚动列表，每只产品一列

**列宽设计**：
- 1-2只产品：列宽 = `(375px - 48px) / 产品数`，填满屏幕
- 3-4只产品：列宽固定 `220px`，超出部分横向滚动，右侧部分露出提示可滑动

产品从 URL `?codes=` 读取，支持页面直链分享。

### ① 基本信息（文字对比列）

```
产品名称（可折行，最多2行）
管理人
托管人
规模 XX亿 | 份额 XX亿份
成立日期
```

### ② 业绩走势（全宽图表）

- Recharts `LineChart`，各产品一条线，颜色区分
- 南方产品线加粗（`strokeWidth: 2.5`），其他（`strokeWidth: 1.5`）
- 时间范围切换：近1月 / 近3月 / 近1年 / 今年以来
- 超额收益率：作为进阶功能，本次留占位，显示"超额收益率（即将上线）"

### ③ 风险控制（全宽图表）

- 最大回撤：`BarChart` 横向柱状图
- 夏普比率：本次显示"-"占位（需无风险利率参数）
- 年化波动率：基于 nav 日收益率标准差计算，展示数值对比行

### ④ 持仓情况（文字对比列）

- 各产品前10大持仓，数据来源 `fund_portfolio`（最新季报，标注季报期）
- 持仓为空时显示"暂无持仓数据"

### ⑤ 费率信息（文字对比列）

| 费率项 | 产品A | 产品B | … |
|--------|-------|-------|---|
| 管理费 | 0.5% | 0.5% | |
| 托管费 | 0.1% | 0.1% | |

`m_fee`、`c_fee` 直接从 `PeerFund`（已持久化）读取，无需额外 API。

### ⑥ 分红信息（文字对比列）

- 近3年分红记录，数据来源 `fund_div`
- 显示分红日期 + 每份分红金额

### ⑦ 获奖信息

Tushare 无该接口，显示"暂无获奖数据（数据源待接入）"。

---

## Store 设计（PeerSlice）

PeerSlice 定义在 `src/store/peerSlice.ts`，以**纯函数形式**导出（接受 `set`/`get` 参数，返回 slice 对象），在 `store/index.ts` 中合并。

**`peerSlice.ts` 禁止导入 `store/index.ts`**，避免循环依赖。

```ts
// PeerSlice 状态
interface PeerSlice {
  pools: PeerPool[]                          // 内存中的池列表（从 IndexedDB 加载）
  peerLoading: boolean                       // 独立 loading key，避免与 FundsSlice.loading 冲突
  indexReady: boolean                        // 全市场索引是否就绪
  poolExtras: Record<string, PoolExtra>      // 池内产品的异步扩展数据（规模、业绩等）
  loadPools: () => Promise<void>             // 从 IndexedDB 加载池列表到内存
  savePool: (pool: PeerPool) => Promise<void>
  deletePool: (id: string) => Promise<void>
  buildFundIndex: () => Promise<void>        // 构建全市场索引（防重入）
  searchFunds: (keyword: string, filters?: SearchFilters) => Promise<FundIndexEntry[]>
  fetchPoolExtras: (poolId: string) => Promise<void>
}
```

---

## IndexedDB 封装（peerDb.ts）

```ts
// src/services/peerDb.ts
import { openDB } from 'idb'

// 防重入标志
let indexBuilding = false

const db = openDB('peer-module', 1, {
  upgrade(db) {
    db.createObjectStore('pools', { keyPath: 'id' })
    db.createObjectStore('fundIndex', { keyPath: 'ts_code' })
  },
})

// 检查索引是否有效（存在且未过期）
export async function isFundIndexValid(): Promise<boolean> {
  const meta = await (await db).get('fundIndex', 'indexMeta')
  if (!meta) return false
  return Date.now() - meta.builtAt < 24 * 60 * 60 * 1000
}

// 构建索引（防重入，使用 Promise.all 批量写入避免 IDB 事务自动提交）
export async function buildFundIndex(funds: FundIndexEntry[]): Promise<void> {
  if (indexBuilding) return
  indexBuilding = true
  try {
    const tx = (await db).transaction('fundIndex', 'readwrite')
    await tx.store.clear()
    await Promise.all(funds.map(f => tx.store.put(f)))
    // 元数据记录使用 ts_code 字段作为 key（与 keyPath:'ts_code' 一致）
    await tx.store.put({ ts_code: 'indexMeta', builtAt: Date.now() } as any)
    await tx.done
  } finally {
    indexBuilding = false
  }
}

// 本地搜索
export async function searchFundIndex(keyword: string): Promise<FundIndexEntry[]> {
  const all = await (await db).getAll('fundIndex')
  const kw = keyword.toLowerCase()
  return all.filter(f =>
    f.ts_code && (f.name?.toLowerCase().includes(kw) || f.ts_code.toLowerCase().includes(kw))
  )
}
```

---

## 新增文件清单

| 文件 | 职责 |
|------|------|
| `src/types/peer.ts` | 同业相关类型定义（PeerPool、PeerFund、FundIndexEntry、CompetitorResult 等）|
| `src/services/peerDb.ts` | IndexedDB 操作封装（idb 库）|
| `src/store/peerSlice.ts` | PeerSlice 纯函数定义（不导入 store/index.ts）|
| `src/pages/PeerPage.tsx` | 同业池列表页（替换占位）|
| `src/pages/PeerPoolPage.tsx` | 单池详情页 |
| `src/pages/PeerPKPage.tsx` | PK 详情页 |
| `src/components/peer/PoolCard.tsx` | 池列表卡片 |
| `src/components/peer/PoolEditModal.tsx` | 创建/编辑池底部弹窗（含搜索）|
| `src/components/peer/FundSearchPanel.tsx` | 全市场基金搜索面板（含筛选）|
| `src/components/peer/CompetitorRecommend.tsx` | 竞品推荐列表组件 |
| `src/components/peer/PeerCompareTable.tsx` | 多维对比表格 |
| `src/components/peer/PeerAIAnalysis.tsx` | AI 分析区块 |
| `src/components/peer/PKColumn.tsx` | PK 页文字对比列（①④⑤⑥）|

**需安装的新依赖：**
- `idb`（IndexedDB Promise 封装，~2KB gzip）
- `nanoid@3`（v3 为 CJS 兼容，无需配置 ESM）

---

## 视觉规范（延续现有系统）

- 页面背景：`#f0f6ff`
- 卡片：白底 + `border: 1px solid #e8f0fe` + `box-shadow: 0 2px 12px rgba(22,119,255,0.08)`
- 南方产品：额外加 `border-left: 4px solid #1677ff`
- Section 标题：3×13px 蓝色渐变竖条 span + 文字
- 主按钮：`background: linear-gradient(135deg, #1677ff, #0ea5e9)`，白色文字
- 金色点缀（推荐标签）：`#e8a020` / `#fff8ed`
- PeerSlice loading key：`peerLoading`（不使用 `loading`，避免与 FundsSlice/IndicesSlice 冲突）
- 字体：Noto Sans SC + DM Mono

---

## 不在本次范围

- 超额收益率走势（需指数日线与 NAV 日期对齐，留占位）
- 夏普比率（需无风险利率参数，留占位）
- 跟踪误差计算（留占位行）
- 获奖信息接口接入（留占位）
- 基金经理筛选（需逐只查询，留后续）
- 同业池分享/导出
- 流式 AI 输出（SSE）
