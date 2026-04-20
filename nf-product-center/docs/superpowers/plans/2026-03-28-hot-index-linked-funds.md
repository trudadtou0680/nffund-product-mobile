# 热门指数关联产品增强 Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将热门指数关联产品从仅匹配 ETF 的 benchmark 字段，升级为同时覆盖场外主动基金（名称匹配 + 持仓行业评分），并在首页 IndexWidget 中展示 ETF/主动 徽章与持仓匹配度。

**Architecture:** 新增静态行业映射表 `sectorStockMap.ts` + 关键词规范化函数，改造 `fetchHotIndices` 同步匹配逻辑，新增 store action `fetchHoldingScores` 封装异步持仓评分，IndexWidget 展开时调用该 action 并更新 UI 徽章。首页数据流不变（`fetchFunds().then(fetchHotIndices)`），只是关联产品覆盖范围更广。

**Tech Stack:** React 18, TypeScript, Zustand, Tushare API (`fund_portfolio`)

**Spec:** `docs/superpowers/specs/2026-03-28-hot-index-linked-funds-design.md`

---

## 文件改动一览

| 操作 | 文件 | 职责 |
|------|------|------|
| 新建 | `src/utils/sectorStockMap.ts` | 行业关键词 → 股票代码 Set 静态映射表 + `getCanonicalKeyword()` |
| 修改 | `src/types/index.ts` | `LinkedFund` 增加 `market`、`matchScore`、`holdingScore` 字段 |
| 修改 | `src/store/index.ts` | `IndicesSlice` 增加 `fetchHoldingScores` action；`fetchHotIndices` 升级为三层匹配 |
| 修改 | `src/components/index/IndexWidget.tsx` | `handleExpand` 调用 `fetchHoldingScores`；关联列表行增加徽章和持仓匹配度 |

---

## Chunk 1: 静态映射表与类型扩展

### Task 1: 新建 `src/utils/sectorStockMap.ts`

**Files:**
- Create: `src/utils/sectorStockMap.ts`

- [ ] **Step 1: 创建文件**

```typescript
// src/utils/sectorStockMap.ts

/**
 * 行业规范关键词 → A股股票代码集合（6位，不含后缀）
 * 用于持仓评分：fund_portfolio.symbol 与此 Set 做 has() 查找
 */
export const SECTOR_STOCK_MAP: Record<string, Set<string>> = {
  '医药': new Set([
    '600276', // 恒瑞医药
    '300015', // 爱尔眼科
    '603259', // 药明康德
    '000727', // 华东医药
    '600196', // 复星医药
    '002001', // 新和成
    '300760', // 迈瑞医疗
    '600867', // 通化东宝
    '002415', // 海康威视（医疗设备）
    '603517', // 绝味食品
    '688041', // 海光信息
    '300347', // 泰格医药
    '002821', // 凯莱英
    '603893', // 瑞芯微
    '300529', // 健帆生物
  ]),
  '白酒': new Set([
    '600519', // 贵州茅台
    '000858', // 五粮液
    '000568', // 泸州老窖
    '600809', // 山西汾酒
    '002304', // 洋河股份
    '000596', // 古井贡酒
    '603369', // 今世缘
    '600779', // 水井坊
    '000799', // 酒鬼酒
    '603589', // 口子窖
  ]),
  '新能源': new Set([
    '300750', // 宁德时代
    '601012', // 隆基绿能
    '300274', // 阳光电源
    '002594', // 比亚迪
    '601615', // 明阳智能
    '688599', // 天合光能
    '002459', // 晶澳科技
    '600438', // 通威股份
    '688223', // 晶科能源
    '300997', // 华宝新能
    '002129', // 中环股份
    '688390', // 固德威
  ]),
  '半导体': new Set([
    '688981', // 中芯国际
    '603986', // 韦尔股份
    '603601', // 兆易创新
    '002049', // 紫光国微
    '688008', // 澜起科技
    '688012', // 中微公司
    '688036', // 传音控股
    '688041', // 海光信息
    '688396', // 华润微
    '300661', // 圣邦股份
    '002230', // 科大讯飞
    '688256', // 寒武纪
    '300454', // 深信服
    '002179', // 中航光电
  ]),
  '消费': new Set([
    '603288', // 海天味业
    '600887', // 伊利股份
    '000333', // 美的集团
    '600436', // 片仔癀
    '002415', // 海康威视
    '000858', // 五粮液
    '600690', // 海尔智家
    '000651', // 格力电器
    '002714', // 牧原股份
    '300498', // 温氏股份
    '603605', // 珀莱雅
    '002507', // 涪陵榨菜
  ]),
  '军工': new Set([
    '600760', // 中航沈飞
    '600893', // 航发动力
    '600038', // 中直股份
    '000768', // 中航西飞
    '002190', // 成飞集成
    '600316', // 洪都航空
    '600297', // 航发控制
    '000792', // 盐湖股份
    '002013', // 中航机电
    '688256', // 寒武纪（军用AI）
    '300450', // 先导智能
    '002985', // 北摩高科
  ]),
  '银行': new Set([
    '600036', // 招商银行
    '601398', // 工商银行
    '000001', // 平安银行
    '601288', // 农业银行
    '601939', // 建设银行
    '601166', // 兴业银行
    '601328', // 交通银行
    '600000', // 浦发银行
    '002142', // 宁波银行
    '601169', // 北京银行
    '600016', // 民生银行
    '601818', // 光大银行
  ]),
  '证券': new Set([
    '300059', // 东方财富
    '600030', // 中信证券
    '601688', // 华泰证券
    '000776', // 广发证券
    '601211', // 国泰君安
    '600999', // 招商证券
    '601375', // 中原证券
    '002736', // 国信证券
    '601901', // 方正证券
    '601555', // 东吴证券
    '601066', // 中信建投
  ]),
  '新能源汽车': new Set([
    '002594', // 比亚迪
    '300014', // 亿纬锂能
    '002460', // 赣锋锂业
    '002466', // 天齐锂业
    '300750', // 宁德时代
    '603799', // 华友钴业
    '300014', // 亿纬锂能
    '002812', // 恩捷股份
    '688180', // 君实生物
    '601127', // 小康股份
    '002252', // 上汽集团
    '000625', // 长安汽车
  ]),
  '人工智能': new Set([
    '002230', // 科大讯飞
    '688256', // 寒武纪
    '002415', // 海康威视
    '300059', // 东方财富
    '603986', // 韦尔股份
    '688036', // 传音控股
    '000977', // 浪潮信息
    '300033', // 同花顺
    '002065', // 东软集团
    '688111', // 金山办公
    '300454', // 深信服
    '002236', // 大华股份
  ]),
}

/**
 * 将指数名称规范化为 SECTOR_STOCK_MAP 的键
 * 优先查硬编码映射，fallback 到正则分词最长有效 token
 */
const NAME_TO_KEYWORD: Record<string, string> = {
  '医药生物': '医药',
  '医疗': '医药',
  '医疗卫生': '医药',
  '生物医药': '医药',
  '创新药': '医药',
  '白酒': '白酒',
  '中证白酒': '白酒',
  '新能源': '新能源',
  '光伏': '新能源',
  '光伏产业': '新能源',
  '新能源汽车': '新能源汽车',
  '半导体': '半导体',
  '半导体芯片': '半导体',
  '芯片': '半导体',
  '集成电路': '半导体',
  '消费': '消费',
  '消费服务': '消费',
  '食品饮料': '消费',
  '军工': '军工',
  '国防': '军工',
  '银行': '银行',
  '证券': '证券',
  '券商': '证券',
  '证券公司': '证券',
  '人工智能': '人工智能',
  'AI': '人工智能',
}

export function getCanonicalKeyword(indexName: string): string | null {
  // 去除括号内容和常见后缀
  const cleaned = indexName
    .replace(/\(.*?\)/g, '')
    .replace(/(指数|收益率|成份|综合|全收益)$/g, '')
    .trim()

  // 1. 硬编码映射优先
  for (const [fragment, keyword] of Object.entries(NAME_TO_KEYWORD)) {
    if (cleaned.includes(fragment)) return keyword
  }

  // 2. fallback：分词后取长度 >= 2 的 token，尝试直接匹配 SECTOR_STOCK_MAP 键
  const tokens = cleaned.split(/[·\s]/).filter((k) => k.length >= 2)
  for (const token of tokens) {
    if (SECTOR_STOCK_MAP[token]) return token
  }

  return null
}
```

- [ ] **Step 2: 验证文件可编译（运行 dev server 或 tsc）**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | head -30
```

期望：无错误，或只有与本文件无关的既有错误。

- [ ] **Step 3: 提交**

```bash
git add src/utils/sectorStockMap.ts
git commit -m "feat: add sectorStockMap and getCanonicalKeyword utility"
```

---

### Task 2: 扩展 `LinkedFund` 类型

**Files:**
- Modify: `src/types/index.ts`（第 163-167 行）

- [ ] **Step 1: 更新 `LinkedFund` interface**

将原来的：
```typescript
export interface LinkedFund {
  ts_code: string
  name: string
  pct_chg: number | null   // 当日涨幅（从 NAV 计算）
}
```

替换为：
```typescript
export interface LinkedFund {
  ts_code: string
  name: string
  pct_chg: number | null      // 当日涨幅（从 NAV 计算）
  market: 'E' | 'O'           // ETF 或场外
  matchScore: number           // Layer 1/2 初始评分（100=benchmark，50=name）
  holdingScore: number | null  // 持仓行业相关度（null=未加载，0=已加载无匹配）
}
```

- [ ] **Step 2: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | head -40
```

期望：出现关于 `LinkedFund` 缺少新字段（`market`、`matchScore`、`holdingScore`）的错误——这是预期的，后续步骤会修复。

- [ ] **Step 3: 提交（只提交类型文件）**

```bash
git add src/types/index.ts
git commit -m "feat: extend LinkedFund type with market/matchScore/holdingScore"
```

> **注意：** `src/store/index.ts` 的 `IndicesSlice` interface 扩展和 `fetchHoldingScores` 实现会在 Task 4 一起提交，保证不出现接口声明有但实现缺失的中间状态。

---

## Chunk 2: Store 逻辑升级

### Task 3: 升级 `fetchHotIndices` 同步匹配逻辑

**Files:**
- Modify: `src/store/index.ts`（第 143-195 行 `fetchHotIndices`）

需要在文件顶部增加 import：
```typescript
import { getCanonicalKeyword } from '../utils/sectorStockMap'
```

- [ ] **Step 1: 替换 `fetchHotIndices` 中关联产品匹配部分（第 173-189 行）**

将原来的：
```typescript
// 4. 关联南方基金产品（用指数名称关键词匹配 benchmark 字段）
const allFunds = get().list
const hotIndices: HotIndex[] = withDaily.map(({ info, daily, linkedFunds: _ }) => {
  // 提取指数名称关键词（去掉"指数"、"收益率"等后缀，取核心词）
  const idxName = info.name.replace(/\(.*?\)/g, '').replace(/(指数|收益率|成份|综合)$/g, '').trim()
  const keywords = idxName.split(/[·\s]/).filter((k) => k.length >= 2)

  const linked: LinkedFund[] = allFunds
    .filter((f) => {
      if (!f.benchmark) return false
      return keywords.some((kw) => f.benchmark.includes(kw))
    })
    .slice(0, 8)
    .map((f) => ({ ts_code: f.ts_code, name: f.name, pct_chg: null }))

  return { info, daily, linkedFunds: linked }
})
```

替换为：
```typescript
// 4. 关联南方基金产品（三层评分：benchmark=100, 名称=50, 不叠加）
const allFunds = get().list
const hotIndices: HotIndex[] = withDaily.map(({ info, daily }) => {
  const keyword = getCanonicalKeyword(info.name)

  // 对每只基金计算初始 matchScore
  const scored = allFunds.flatMap((f) => {
    // Layer 1: benchmark 精确匹配
    const benchmarkHit = keyword && f.benchmark?.includes(keyword)
    if (benchmarkHit) {
      return [{ f, score: 100 }]
    }
    // Layer 2: 基金名称匹配（仅 Layer 1 未命中时）
    const nameHit = keyword && f.name?.includes(keyword)
    if (nameHit) {
      return [{ f, score: 50 }]
    }
    return []
  })

  const linked: LinkedFund[] = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ f, score }) => ({
      ts_code: f.ts_code,
      name: f.name,
      pct_chg: null,
      market: f.market as 'E' | 'O',
      matchScore: score,
      holdingScore: null,
    }))

  return { info, daily, linkedFunds: linked }
})
```

- [ ] **Step 2: 在文件顶部添加 import**

在 `src/store/index.ts` 第 4 行（`import { calcYtdAnn...` 之后）添加：
```typescript
import { getCanonicalKeyword, SECTOR_STOCK_MAP } from '../utils/sectorStockMap'
```

- [ ] **Step 3: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | head -40
```

期望：`fetchHoldingScores` 未实现的错误，`LinkedFund` 相关的错误应已消除。

- [ ] **Step 4: 提交**

```bash
git add src/store/index.ts
git commit -m "feat: upgrade fetchHotIndices with 3-layer fund matching (benchmark + name)"
```

---

### Task 4: 新增 `fetchHoldingScores` store action

**Files:**
- Modify: `src/store/index.ts`（在 `fetchHotIndices` 之后新增 action，同时更新 `IndicesSlice` interface）

- [ ] **Step 1: 在 `src/store/index.ts` 的 `IndicesSlice` interface（第 23-27 行）中增加 `fetchHoldingScores` 声明**

```typescript
interface IndicesSlice {
  hotIndices: HotIndex[]
  loading: boolean
  fetchHotIndices: () => Promise<void>
  fetchHoldingScores: (indexTsCode: string) => Promise<void>  // 新增
}
```

- [ ] **Step 2: 将 `getFundPortfolio` 添加到 `src/store/index.ts` 第 3 行的 import 中**

将原来的：
```typescript
import { getFundList, getFundManagers, getFundNav, getFundShare, getIndexList, getIndexDaily } from '../services/tushare'
```

替换为：
```typescript
import { getFundList, getFundManagers, getFundNav, getFundShare, getIndexList, getIndexDaily, getFundPortfolio } from '../services/tushare'
```

- [ ] **Step 3: 在 store 的 `fetchHotIndices` action 之后（`set({ hotIndices, loading: false })` 那段结束后），新增 `fetchHoldingScores`**

```typescript
fetchHoldingScores: async (indexTsCode: string) => {
  const { hotIndices } = get()  const target = hotIndices.find((i) => i.info.ts_code === indexTsCode)
  if (!target) return

  const keyword = getCanonicalKeyword(target.info.name)
  const stockSet = keyword ? SECTOR_STOCK_MAP[keyword] : null

  // 只处理场外基金（market=O）且尚未加载持仓分数的
  const otcFunds = target.linkedFunds.filter(
    (f) => f.market === 'O' && f.holdingScore === null
  )
  if (!otcFunds.length) return

  const results = await Promise.allSettled(
    otcFunds.map((f) => getFundPortfolio(f.ts_code))
  )

  // 函数式 updater，避免并发竞态
  set((s) => {
    const newIndices = s.hotIndices.map((idx) => {
      if (idx.info.ts_code !== indexTsCode) return idx

      const updatedFunds = idx.linkedFunds.map((fund) => {
        const otcIdx = otcFunds.findIndex((f) => f.ts_code === fund.ts_code)
        if (otcIdx === -1) return fund // ETF 或已评分，不动

        const r = results[otcIdx]
        if (r.status !== 'fulfilled' || !r.value.length) {
          return { ...fund, holdingScore: 0 }
        }

        // 取最新一期（end_date 最大）
        const latestEndDate = r.value.reduce(
          (a, b) => (a.end_date > b.end_date ? a : b)
        ).end_date
        const latest = r.value.filter((p) => p.end_date === latestEndDate)

        // 计算目标行业持仓占比之和，上限 100
        const holdingRatio = stockSet
          ? latest
              .filter((p) => stockSet.has(p.symbol))
              .reduce((sum, p) => sum + (p.stk_mkv_ratio ?? 0), 0)
          : 0
        const holdingScore = Math.min(holdingRatio, 100)

        return { ...fund, holdingScore }
      })

      // 重新排序：matchScore + holdingScore*2（null 视为 0）
      const sorted = [...updatedFunds].sort((a, b) => {
        const sa = a.matchScore + (a.holdingScore ?? 0) * 2
        const sb = b.matchScore + (b.holdingScore ?? 0) * 2
        return sb - sa
      })

      return { ...idx, linkedFunds: sorted }
    })

    return { hotIndices: newIndices }
  })
},
```

- [ ] **Step 4: 验证类型检查通过**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | head -40
```

期望：无 TypeScript 错误。

- [ ] **Step 5: 提交**

```bash
git add src/store/index.ts
git commit -m "feat: add fetchHoldingScores store action for async portfolio scoring"
```

---

## Chunk 3: UI 更新

### Task 5: 更新 `IndexWidget` — 触发持仓评分 + 展示徽章

**Files:**
- Modify: `src/components/index/IndexWidget.tsx`

- [ ] **Step 1: 在组件顶部增加 `fetchHoldingScores` 从 store 取出**

在 `IndexWidget` 函数体中，找到：
```typescript
export default function IndexWidget({ index }: Props) {
  const { info, daily, linkedFunds } = index
  const navigate = useNavigate()
  const [expanded, setExpanded] = useState(false)
  const [fundPcts, setFundPcts] = useState<Record<string, number | null>>({})
```

修改为：
```typescript
export default function IndexWidget({ index }: Props) {
  const { info, daily, linkedFunds } = index
  const navigate = useNavigate()
  const fetchHoldingScores = useStore((s) => s.fetchHoldingScores)
  const [expanded, setExpanded] = useState(false)
  const [fundPcts, setFundPcts] = useState<Record<string, number | null>>({})
```

同时在文件顶部 import 中增加 `useStore`：
```typescript
import { useStore } from '../../store'
```

- [ ] **Step 2: 更新 `handleExpand` 调用 `fetchHoldingScores`**

完整替换 `handleExpand` 函数为以下内容（`fetchHoldingScores` 在 `if (next)` 中无条件调用；store action 内部已有 `if (!otcFunds.length) return` 保护，linkedFunds 为空时会立即退出，无副作用）：
```typescript
const handleExpand = async () => {
  const next = !expanded
  setExpanded(next)
  if (next) {
    fetchHoldingScores(info.ts_code)
  }
  if (next && linkedFunds.length) {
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
```

- [ ] **Step 3: 更新关联产品行 JSX，增加徽章和持仓匹配度**

将原来的：
```tsx
{linkedFunds.map((f) => (
  <div key={f.ts_code} style={styles.fundRow} onClick={() => navigate(`/products/${f.ts_code}`)}>
    <div style={styles.fundName}>{f.name}</div>
    <PctSpan value={fundPcts[f.ts_code] ?? null} />
  </div>
))}
```

替换为：
```tsx
{linkedFunds.map((f) => (
  <div key={f.ts_code} style={styles.fundRow} onClick={() => navigate(`/products/${f.ts_code}`)}>
    <div style={styles.fundName}>{f.name}</div>
    <div style={styles.fundRight}>
      {/* 市场类型徽章 */}
      <span style={f.market === 'E' ? styles.badgeETF : styles.badgeActive}>
        {f.market === 'E' ? 'ETF' : '主动'}
      </span>
      {/* 持仓匹配度 */}
      {f.holdingScore === null && f.market === 'O' && (
        <span style={styles.holdingLoading}>…</span>
      )}
      {f.holdingScore != null && f.holdingScore > 0 && (
        <span style={styles.holdingText}>持仓 {f.holdingScore.toFixed(0)}%</span>
      )}
      <PctSpan value={fundPcts[f.ts_code] ?? null} />
    </div>
  </div>
))}
```

- [ ] **Step 4: 在 `styles` 对象末尾添加新样式**

```typescript
fundRight: {
  display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0,
},
badgeETF: {
  fontSize: 10, padding: '1px 5px', borderRadius: 10,
  background: '#e8f0fe', color: '#1677ff',
  border: '1px solid #c8dbff', whiteSpace: 'nowrap' as const,
},
badgeActive: {
  fontSize: 10, padding: '1px 5px', borderRadius: 10,
  background: '#fff8ed', color: '#e8a020',
  border: '1px solid #f5d78e', whiteSpace: 'nowrap' as const,
},
holdingLoading: { fontSize: 10, color: '#b0bec5' },
holdingText: { fontSize: 10, color: '#8898aa', whiteSpace: 'nowrap' as const },
```

- [ ] **Step 5: 验证类型检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit 2>&1 | head -40
```

期望：无 TypeScript 错误。

- [ ] **Step 6: 启动开发服务器手动验证**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npm run dev
```

验证项：
1. 首页热门指数区域正常显示
2. 点击展开某个指数，关联产品列表中出现 ETF（蓝色）和主动（金色）徽章
3. 主动基金行出现 `…` 占位，片刻后变为"持仓 XX%"或消失（holdingScore=0 时不显示）
4. 有场外主动基金出现在列表中（如医药、白酒类指数下能看到相关主动基金）

- [ ] **Step 7: 提交**

```bash
git add src/components/index/IndexWidget.tsx
git commit -m "feat: show ETF/active badge and holding score in IndexWidget linked funds"
```

---

## Chunk 4: 收尾与验证

### Task 6: 全局类型检查与最终验证

- [ ] **Step 1: 全量 tsc 检查**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npx tsc --noEmit
```

期望：零错误。

- [ ] **Step 2: 构建验证**

```bash
cd /Users/dyt/cc-test/nanfang-pms && npm run build 2>&1 | tail -20
```

期望：构建成功，无 error。

- [ ] **Step 3: 更新内存文件**

在 `/Users/dyt/.claude/projects/-Users-dyt-cc-test-nanfang-pms/memory/MEMORY.md` 中追加：
```
## 热门指数关联产品增强（2026-03-28）
- sectorStockMap.ts：行业关键词 → A股代码 Set，getCanonicalKeyword() 规范化指数名
- fetchHotIndices：三层评分（benchmark=100, 名称=50, 持仓*2）
- fetchHoldingScores：store action，展开时触发，函数式 updater 避免竞态
- LinkedFund 新增 market/matchScore/holdingScore 字段
```
