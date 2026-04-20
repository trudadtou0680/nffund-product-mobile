# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目简介

南方基金内部产品管理系统，移动端 Web App（iPhone X 尺寸，375px），React + TypeScript + Vite。

## 常用命令

```bash
npm run dev      # 启动开发服务器（含 Vite 代理）
npx vite build   # 仅 Vite 打包（跳过 tsc，用于快速验证）
npm run build    # tsc 类型检查 + Vite 构建（注意：预存 2 个 ImportMeta.env 错误会导致失败）
npx tsc --noEmit # 类型检查（有 2 个预存的 ImportMeta.env 错误，可忽略）
npm run preview  # 预览构建产物
```

未配置测试框架。

## 架构说明

### 数据流

所有外部 API 请求通过 Vite 开发代理转发（`vite.config.mjs`）：
- `/tushare` → `https://api.tushare.pro` — 基金/指数行情数据
- `/bailian` → `https://coding.dashscope.aliyuncs.com` — 百炼 Coding Plan AI（OpenAI 兼容格式）

密钥存放于 `.env`：`VITE_TUSHARE_TOKEN`、`VITE_BAILIAN_API_KEY`。

**注意**：`npm run build` 使用 `tsc && vite build`，因 `src/services/claude.ts` 和 `src/services/tushare.ts` 各有一个 `ImportMeta.env` 类型错误（项目配置问题，不影响 Vite 运行），会导致构建脚本报错。开发时用 `npx vite build` 验证打包。

### 状态管理

单一 Zustand Store（`src/store/index.ts`），包含四个切片：
- **FundsSlice** — `list`（全部在运南方基金产品，ETF+场外）、`extras`（按需懒加载：基金经理、净值日期、当日涨幅、今年以来年化、最大回撤、权益仓位模拟、规模）、`activeTags`/`tagLogic`（标签筛选）、`advancedConditions`/`advancedLogic`（高级选品）
- **IndicesSlice** — `hotIndices`（从约 35 个预设赛道/行业/主题指数中取涨幅前 6），每条含 `linkedFunds`（三层评分匹配关联产品）；`fetchHoldingScores(indexTsCode)` 异步计算持仓行业相关度
- **ChatSlice** — `messages`、`isLoading`
- **PeerSlice**（`src/store/peerSlice.ts`）— 同业池管理，在 `store/index.ts` 以 `...createPeerSlice(set as any, get as any)` 合并。**注意**：`peerSlice.ts` 禁止导入 `./index`（会造成循环依赖）

`useFilteredFunds()` 是从 store 文件导出的派生选择器，过滤管道：文本搜索 → 标签筛选（AND/OR）→ 高级条件（AND/OR）。

### 关键模式

**Tushare 响应解析**（`src/services/tushare.ts`）：Tushare 返回 `{ data: { fields: string[], items: [][] } }`，`post()` 工具函数将 fields+items 压缩为类型化对象。调用时需显式传 `fields` 参数，否则部分字段（如 `total_netasset`）不会返回。

**规模计算**：`fund_nav` 的 `total_netasset` 字段实际返回 null，改用 `fund_share`（最新份额，单位：万份）× `unit_nav` = 规模（万元）。`fmtScale` 函数中 `>= 10000` 万元显示为亿。

**AI 接口**（`src/services/claude.ts`）：
- `sendMessage(messages)`：Chat 页 Agentic Loop 专用，注入 Tushare 工具 + 系统 prompt，调百炼 `/bailian/v1/chat/completions`，模型 `qwen3.5-plus`
- `sendAnalysisMessage(prompt)`：同业分析专用，无工具注入，无流式，同步返回文本。两者**不可互换**。

**AI Agentic Loop**（`src/hooks/useChat.ts`）：向百炼发送消息，遇到 `finish_reason === 'tool_calls'` 时调用 Tushare 工具，追加 `role: 'tool'` 消息后继续循环，直到非 tool_calls。共四个工具：`search_funds`、`get_fund_detail`、`get_fund_nav`、`get_index_data`。

**懒加载扩展数据**（`src/components/fund/FundTable.tsx`）：每张基金卡片使用 `IntersectionObserver` 监听，滚动进入视口时触发 `fetchExtra(ts_code)`，并发拉取基金经理（`fund_manager`）、净值历史（`fund_nav`）、份额（`fund_share`）。

**列表排序**（`src/pages/ProductListPage.tsx`）：extras 懒加载，排序不能放在 selector 里（会导致列表跳动）。用 `useState` + `useEffect` 实现：等前10个基金 extras 加载完后触发一次排序并锁定（`sorted` flag），过滤条件变化时重置。

**指数关联产品**（`src/store/index.ts` `fetchHotIndices`）：三层评分（benchmark 精确匹配=100分，基金名称匹配=50分，持仓行业相关度异步补充）。宽基指数（沪深300/中证1000 等）`getCanonicalKeyword` 返回 null 时 fallback 到原始关键词分词匹配 benchmark 字段。关联 ETF 和场外主动基金。

**行业关键词映射**（`src/utils/sectorStockMap.ts`）：`SECTOR_STOCK_MAP`（行业关键词 → A股代码 Set）+ `getCanonicalKeyword()`（指数名规范化）。`NAME_TO_KEYWORD` 中更长的关键词（如 `'新能源汽车'`）必须排在更短的（`'新能源'`）之前，避免 `includes` 误匹配。

**净值计算工具**（`src/utils/navCalc.ts`）：`calcYtdAnn`（今年以来年化）和 `calcYtdMaxDrawdown`（今年以来最大回撤，正数表示）被 store 和 ProductDetailPage 共用。

**同业模块 IndexedDB**（`src/services/peerDb.ts`）：使用 `idb@8` 封装，两个 store：
- `pools`（keyPath: `id`）— 同业池
- `fundIndex`（keyPath: `ts_code`）— 全市场基金索引，元数据记录使用 `ts_code='indexMeta'`
- `buildFundIndex` 使用 `Promise.all` 批量写入防 IDB 事务自动提交；模块级 `indexBuilding` flag 防并发重建

### 路由结构

```
/                    → HomePage          （AI 问答 + 热门指数横向滚动，点击指数弹出关联产品 sheet）
/products            → ProductListPage   （卡片列表，标签筛选，高级选品，懒加载扩展数据）
/products/:code      → ProductDetailPage （净值走势图、资产饼图、分红表格）
/peer                → PeerPage          （同业池列表，含搜索、池内产品数据展开）
/peer/:poolId        → PeerPoolPage      （单池详情：南方产品高亮、多维对比表格、AI 分析、发起 PK）
/peer/:poolId/pk     → PeerPKPage        （产品 PK，最多4只，横滑；业绩走势图全宽，文字列横滑）
```

底部 Tab 导航在 `App.tsx` 的 `BottomNav` 组件中。首页 `/` 使用精确匹配，其他 Tab 使用 `startsWith`。

### 视觉系统

主题为「清晨金融」，浅色科技感风格，所有样式均以 React inline styles（`styles` 对象）写在各组件文件末尾，无独立 CSS 文件。

**色彩规范**（无 CSS 变量，直接写色值）：

| 用途 | 色值 |
|---|---|
| 主蓝（按钮/激活/图表） | `#1677ff` |
| 渐变蓝（Header/CTA） | `linear-gradient(135deg, #1677ff, #0ea5e9)` |
| 金色点缀（激活 tag/badge/装饰） | `#e8a020` |
| 金色标签背景 | `#fff8ed` |
| 页面背景 | `#f0f6ff`（`html` 层为 `#fff`） |
| 深文字 | `#0d1f3c` |
| 次要文字 | `#8898aa` |
| 涨（红） | `#f04040` |
| 跌（绿） | `#12b76a` |
| 卡片边框 | `#e8f0fe` |

**字体**：`index.html` 通过 Google Fonts 引入 `Noto Sans SC`（中文正文）和 `DM Mono`（数字等宽）。

**卡片风格**：白底 + `border: 1px solid #e8f0fe` + `border-left: 3px solid #1677ff`（竖条）+ `box-shadow: 0 2px 12px rgba(22,119,255,0.08)`。

**Section 标题**：标题文字前加 3×13px 蓝色渐变竖条（`inline-block` span）。

**底部 sheet 弹窗**（IndexWidget、PoolEditModal、PeerPKPage 等）：`position: fixed; bottom: 0; borderRadius: 18px 18px 0 0`，header 用渐变蓝背景。`pkFooter` 等固定在底部的元素用 `bottom: 56`（NAVBAR_H）避免被导航栏遮挡。全宽 header 用 `margin: -12px -16px 0` 突破 `App.tsx` main 的 `padding: 12px 16px`。

### Tushare 接口一览

| 接口 | 用途 |
|---|---|
| `fund_basic` | 基金列表（market=E ETF，market=O 场外）、基金详情 |
| `fund_nav` | 净值历史、当日涨幅计算、今年以来年化/最大回撤；需显式传 fields |
| `fund_share` | 最新份额（万份），用于计算规模 |
| `fund_manager` | 当前基金经理（过滤 `end_date === null`） |
| `fund_portfolio` | 资产配置饼图（仅 ETF 有数据，场外基金返回空）；持仓重合度评分 |
| `fund_div` | 分红历史 |
| `index_basic` | 指数基本信息（SSE/SZSE/CSI 市场） |
| `index_daily` | 指数日线行情（必须传 `ts_code`，不支持按日期批量查询） |
