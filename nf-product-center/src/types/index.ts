// Tushare 数据类型
export interface FundBasic {
  ts_code: string
  name: string
  management: string
  custodian: string
  fund_type: string
  found_date: string
  due_date: string
  list_date: string
  issue_date: string
  delist_date: string
  issue_amount: number
  m_fee: number
  c_fee: number
  duration_year: number
  p_value: number
  min_amount: number
  exp_return: number
  benchmark: string
  status: string
  invest_type: string
  type: string
  trustee: string
  purc_startdate: string
  redm_startdate: string
  market: string
}

export interface FundNav {
  ts_code: string
  ann_date: string
  nav_date: string
  unit_nav: number
  accum_nav: number
  accum_div: number
  net_asset: number
  total_netasset: number
  adj_nav: number
}

export interface FundManager {
  ts_code: string
  name: string
  begin_date: string
  end_date: string | null
}

// 列表行扩展字段（异步加载）
export interface FundExtra {
  manager: string
  pct_chg: number | null
  nav_date: string | null        // 最新净值日期
  ytd_ann: number | null
  ytd_max_drawdown: number | null
  stk_mkv_ratio: number | null
  total_netasset: number | null
}

// 高级选品
export type FilterMetric = 'ytd_ann' | 'ytd_max_drawdown' | 'fund_type' | 'stk_mkv_ratio'
export type FilterOperator = '>' | '<' | '>=' | '<=' | '='
export interface FilterCondition {
  id: string
  metric: FilterMetric
  operator: FilterOperator
  value: string
}

export interface FundPortfolio {
  ts_code: string
  ann_date: string
  end_date: string
  symbol: string
  mkv: number
  amount: number
  stk_mkv_ratio: number
  stk_float_ratio: number
}

export interface FundDiv {
  ts_code: string
  ann_date: string
  base_date: string
  div_proc: string
  ex_date: string
  pay_date: string
  div_cash: number
  base_unit: number
}

export interface IndexInfo {
  ts_code: string
  name: string
  fullname: string
  market: string
  publisher: string
  index_type: string
  category: string
  base_date: string
  base_point: number
  list_date: string
  weight_rule: string
  desc: string
  exp_date: string
}

export interface IndexDaily {
  ts_code: string
  trade_date: string
  close: number
  open: number
  high: number
  low: number
  pre_close: number
  change: number
  pct_chg: number
  vol: number
  amount: number
}

// Chat 类型
export type MessageRole = 'user' | 'assistant'

export interface TextBlock {
  type: 'text'
  text: string
}

export interface ToolUseBlock {
  type: 'tool_use'
  id: string
  name: string
  input: Record<string, unknown>
}

export interface ToolResultBlock {
  type: 'tool_result'
  tool_use_id: string
  content: string
}

/** 产品卡片列表块 */
export interface FundListBlock {
  type: 'fund_list'
  funds: { ts_code: string; name: string; fund_type?: string; pct_chg?: number | null }[]
}

/** 发起 PK 块 */
export interface PKBlock {
  type: 'pk_block'
  funds: { ts_code: string; name: string }[]
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock | FundListBlock | PKBlock

export interface ChatMessage {
  role: MessageRole
  content: string | ContentBlock[]
}

// Tushare 响应
export interface TushareData {
  fields: string[]
  items: (string | number | null)[][]
}

export interface TushareResponse {
  code: number
  msg: string
  data: TushareData
}

// 热门指数（带行情 + 关联南方基金产品）
export interface LinkedFund {
  ts_code: string
  name: string
  pct_chg: number | null      // 当日涨幅（从 NAV 计算）
  market: 'E' | 'O'           // ETF 或场外
  matchScore: number           // Layer 1/2 初始评分（100=benchmark，50=name）
  holdingScore: number | null  // 持仓行业相关度（null=未加载，0=已加载无匹配）
}

export interface HotIndex {
  info: IndexInfo
  daily: IndexDaily | null
  linkedFunds: LinkedFund[]
}
