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
  manager: string | null          // 当前基金经理（逗号分隔）
}

/** FundSearchPanel 的筛选条件 */
export interface SearchFilters {
  fund_type?: string       // 产品类型
  management?: string      // 管理公司
  custodian?: string       // 托管人
  benchmarkKeyword?: string // 跟踪指数关键词
}
