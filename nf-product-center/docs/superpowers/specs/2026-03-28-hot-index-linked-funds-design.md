# 热门指数关联产品增强设计

**日期：** 2026-03-28
**范围：** 热门指数 → 关联南方基金产品匹配逻辑升级

---

## 背景与问题

现有 `fetchHotIndices` 中，关联产品匹配仅依赖 `FundBasic.benchmark` 字段做关键词命中。ETF 的 benchmark 通常精确写明所跟踪的指数（如"中证医疗卫生指数"），因此能被命中；但场外主动基金的 benchmark 一般是复合基准（如"沪深300×60% + 中债总指数×40%"），即使基金名称明确含有"医药"、"生物"等主题词，也无法被匹配，导致关联列表几乎只有 ETF。

---

## 目标

1. ETF 继续用 benchmark 精确匹配
2. 场外主动基金（market=O）额外用基金**名称**关键词匹配
3. 对场外主动基金异步加载持仓数据，按**持仓行业相关度**评分并重新排序
4. UI 区分 ETF 和主动基金，显示持仓匹配度

---

## 方案设计

### 三层评分管道

```
候选基金 (list)
    ↓
[Layer 1] benchmark 关键词匹配 → score = 100（短路：已匹配则跳过 Layer 2）
[Layer 2] 基金名称规范关键词匹配（仅 Layer 1 未命中的基金）→ score = 50
[Layer 3] 持仓行业评分（异步，仅 market=O）→ score += min(holdingRatio, 100) × 2
    ↓
合并去重（同一基金取最高初始分，不叠加 Layer 1 + Layer 2）→ 按 score 降序 → 取前 8
```

**重要去重规则：** 同一基金若 benchmark 和名称均命中（score 应为 `max(100, 50) = 100`），Layer 2 不再叠加，避免 ETF 被 OTC 基金以150分超越。

持仓评分 `holdingRatio` 定义为：`fund_portfolio` 最新一期中，属于目标行业个股的 `stk_mkv_ratio` 之和（已是股票仓位内的相对比例，最高100%）。乘以 2 后最高叠加 200 分，允许高度集中的主动基金超越 ETF，这是预期行为。

---

### 关键词规范化

现有正则 `split(/[·\s]/)` 对无分隔符的指数名称无法正确分词（如"中证半导体芯片"不含分隔符）。

引入 `getCanonicalKeyword(indexName: string): string | null` 函数，维护一张指数名称片段 → 规范关键词的映射（优先）、fallback 到正则分词取最长有效 token。规范关键词同时用于：
- Layer 2 的基金名称匹配
- `sectorStockMap` 的行业键查找

```ts
// 示例
getCanonicalKeyword('中证医药生物') // → '医药'
getCanonicalKeyword('中证半导体芯片') // → '半导体'
getCanonicalKeyword('中证新能源汽车') // → '新能源汽车'
```

---

### 文件改动

#### 新增：`src/utils/sectorStockMap.ts`

静态映射表，结构：`规范行业关键词 → Set<股票代码（6位，不含后缀）>`。

港股通股票暂不纳入（Tushare `fund_portfolio` 返回的 `symbol` 格式与 A 股不同，需单独适配，超出本次范围）。

覆盖约 10 个核心行业，每个行业 20-30 只核心成分股：

| 规范关键词 | 代表个股 |
|------------|---------|
| 医药 | 恒瑞医药(600276)、爱尔眼科(300015)、药明康德(603259)等 |
| 白酒 | 贵州茅台(600519)、五粮液(000858)、泸州老窖(000568)等 |
| 新能源 | 宁德时代(300750)、隆基绿能(601012)、阳光电源(300274)等 |
| 半导体 | 中芯国际(688981)、韦尔股份(603986)、兆易创新(603601)等 |
| 消费 | 海天味业(603288)、伊利股份(600887)、美的集团(000333)等 |
| 军工 | 中航沈飞(600760)、航发动力(600893)、中直股份(600038)等 |
| 银行 | 招商银行(600036)、工商银行(601398)、平安银行(000001)等 |
| 证券 | 东方财富(300059)、中信证券(600030)、华泰证券(601688)等 |
| 新能源汽车 | 比亚迪(002594)、亿纬锂能(300014)、赣锋锂业(002460)等 |
| 人工智能 | 科大讯飞(002230)、寒武纪(688256)、海康威视(002415)等 |

#### 修改：`src/types/index.ts`

扩展 `LinkedFund`：

```ts
export interface LinkedFund {
  ts_code: string
  name: string
  pct_chg: number | null
  market: 'E' | 'O'           // 新增：区分 ETF/场外
  matchScore: number           // 新增：Layer 1/2 初始评分（100 或 50）
  holdingScore: number | null  // 新增：持仓行业相关度（null=未加载，0=已加载无匹配）
}
```

#### 修改：`src/store/index.ts`

**`fetchHotIndices` 同步阶段**（不阻塞渲染，不修改 `loading`）：
1. 现有取涨幅前 6 指数逻辑不变
2. 对每个指数调用 `getCanonicalKeyword` 获取规范关键词
3. 遍历 `list` 做 Layer 1 → Layer 2 评分（Layer 1 命中则不再评 Layer 2）
4. 合并，按 matchScore 降序，取前 8
5. `set({ hotIndices })` — UI 立即可见

**新增 store action：`fetchHoldingScores(indexTsCode: string)`**

持仓评分逻辑封装在 store action 中，而非 component：

```ts
fetchHoldingScores: async (indexTsCode: string) => {
  const { hotIndices } = get()
  const target = hotIndices.find(i => i.info.ts_code === indexTsCode)
  if (!target) return

  const keyword = getCanonicalKeyword(target.info.name)
  const stockSet = keyword ? SECTOR_STOCK_MAP[keyword] : null
  const otcFunds = target.linkedFunds.filter(f => f.market === 'O' && f.holdingScore === null)
  if (!otcFunds.length) return

  const results = await Promise.allSettled(otcFunds.map(f => getFundPortfolio(f.ts_code)))

  // 使用函数式 updater 避免并发竞态
  set(s => {
    const newIndices = s.hotIndices.map(idx => {
      if (idx.info.ts_code !== indexTsCode) return idx
      const updatedFunds = idx.linkedFunds.map((fund, fi) => {
        const otcIdx = otcFunds.findIndex(f => f.ts_code === fund.ts_code)
        if (otcIdx === -1) return fund
        const r = results[otcIdx]
        if (r.status !== 'fulfilled' || !r.value.length) {
          return { ...fund, holdingScore: 0 }
        }
        // 取最新一期（按 end_date 降序，取最大值所在期）
        const latestEndDate = r.value.reduce((a, b) => a.end_date > b.end_date ? a : b).end_date
        const latest = r.value.filter(p => p.end_date === latestEndDate)
        const holdingRatio = stockSet
          ? latest.filter(p => stockSet.has(p.symbol)).reduce((sum, p) => sum + (p.stk_mkv_ratio ?? 0), 0)
          : 0
        const holdingScore = Math.min(holdingRatio, 100)
        return { ...fund, holdingScore }
      })
      // 重新排序
      const sorted = [...updatedFunds].sort((a, b) => {
        const sa = a.matchScore + (a.holdingScore ?? 0) * 2
        const sb = b.matchScore + (b.holdingScore ?? 0) * 2
        return sb - sa
      })
      return { ...idx, linkedFunds: sorted }
    })
    return { hotIndices: newIndices }
  })
}
```

**并发安全：** 使用 Zustand 函数式 `set(s => ...)` 并按 `ts_code` 精确定位更新，多个 IndexWidget 同时展开时不会互相覆盖。

**`loading` 字段：** `fetchHoldingScores` 不修改 `loading`，避免与 `fetchFunds` 共用字段冲突。`holdingScore === null` 本身即加载中信号。

#### 修改：`src/components/index/IndexWidget.tsx`

`handleExpand` 中，展开时调用 store action 而非直接 fetch：

```ts
const fetchHoldingScores = useStore(s => s.fetchHoldingScores)

const handleExpand = async () => {
  const next = !expanded
  setExpanded(next)
  if (next) {
    fetchPcts()          // 现有：拉取当日涨幅
    fetchHoldingScores(index.info.ts_code)  // 新增：触发持仓评分
  }
}
```

关联产品行增加：
- **市场徽章**：`market=E` → 蓝色 `ETF` 小标签；`market=O` → 金色 `主动` 小标签
- **持仓匹配度**：`holdingScore > 0` 时显示灰色小字"持仓 XX%"；`holdingScore === null` 时显示 `…` 占位

---

### 性能与边界

| 场景 | 处理 |
|------|------|
| `fund_portfolio` 返回空（场外基金常见） | `holdingScore=0`，维持初始 matchScore 排序 |
| 指数关键词无法映射到 `sectorStockMap` | 跳过持仓评分，`holdingScore=0` |
| 同一基金 benchmark + 名称均命中 | 取 `max(100, 50) = 100`，不叠加 |
| 多个 IndexWidget 同时展开 | 函数式 updater 按 `ts_code` 精确更新，无竞态 |
| 展开后立即收起，异步结果仍回来 | 正常写入 store，下次展开直接读取缓存值 |
| 港股通个股持仓 | 暂不覆盖，`symbol` 格式不一致，默认不计分 |
| `holdingScore === null` 时排序 | 仅按 `matchScore` 排，holdingScore 未加载视为0计算最终分 |

---

## 数据流图

```
fetchHotIndices()（fetchFunds 完成后触发）
  ├── [同步] Layer1 benchmark 匹配 + Layer2 name 匹配
  ├── linkedFunds 初始排序（matchScore）
  └── set({ hotIndices }) → UI 渲染

用户点击指数展开（IndexWidget.handleExpand）
  ├── fetchPcts() — 现有：拉取各基金当日涨幅
  └── fetchHoldingScores(indexTsCode)
        ├── 对 market=O 基金并发调 getFundPortfolio
        ├── 计算 holdingScore（按 end_date 最新期，匹配 sectorStockMap）
        └── set(s => ...) 函数式更新 → 重排 linkedFunds → UI 更新
```

---

## 不在本次范围内

- 持仓数据跨会话缓存（IndexedDB 等）
- `stock_basic` 动态行业数据拉取（维持静态映射表）
- 指数关联基金超过 8 只时的分页
- 港股通个股持仓评分（`symbol` 格式适配）
- `getFundPortfolio` 接口的 `start_date` 分页优化（数据量较小，暂不限制）
