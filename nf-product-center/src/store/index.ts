import { create } from 'zustand'
import type { FundBasic, FundExtra, HotIndex, LinkedFund, ChatMessage, FilterCondition } from '../types'
import { getFundList, getFundManagers, getFundNav, getFundShare, getIndexList, getIndexDaily, getFundPortfolio } from '../services/tushare'
import { calcYtdAnn, calcYtdMaxDrawdown } from '../utils/navCalc'
import { getCanonicalKeyword, SECTOR_STOCK_MAP } from '../utils/sectorStockMap'
import { createPeerSlice, type PeerSlice } from './peerSlice'

interface FundsSlice {
  list: FundBasic[]
  extras: Record<string, FundExtra>
  searchQuery: string
  loading: boolean
  error: string | null
  activeTags: string[]
  tagLogic: 'AND' | 'OR'
  advancedConditions: FilterCondition[]
  advancedLogic: 'AND' | 'OR'
  fetchFunds: () => Promise<void>
  fetchExtra: (ts_code: string) => Promise<void>
  setSearchQuery: (q: string) => void
  setActiveTags: (tags: string[], logic: 'AND' | 'OR') => void
  setAdvancedFilter: (conditions: FilterCondition[], logic: 'AND' | 'OR') => void
}

interface IndicesSlice {
  hotIndices: HotIndex[]
  loading: boolean
  fetchHotIndices: () => Promise<void>
  fetchHoldingScores: (indexTsCode: string) => Promise<void>
}

interface ChatSlice {
  messages: ChatMessage[]
  isLoading: boolean
  addMessage: (msg: ChatMessage) => void
  setLoading: (v: boolean) => void
  clearChat: () => void
}

type Store = FundsSlice & IndicesSlice & ChatSlice & PeerSlice

// 主流赛道/行业/主题/概念指数代码（CSI/SSE/SZSE，均有日线数据）
const SECTOR_INDEX_CODES = [
  // 大盘基准
  '000300.SH', '000016.SH', '000905.SH', '000852.SH',
  // 科技/成长
  '399006.SZ', '000688.SH', '399673.SZ', '399550.SZ',
  // 行业 - 中证
  '000807.CSI', // 食品饮料
  '000808.CSI', // 医药生物
  '000820.CSI', // 煤炭
  '000827.CSI', // 中证环保
  '000928.CSI', // 中证能源
  '000932.CSI', // 中证消费
  '000933.CSI', // 中证医疗
  '000934.CSI', // 中证金融
  '000935.CSI', // 中证信息
  '000936.CSI', // 中证电信
  '000937.CSI', // 中证公用
  '000938.CSI', // 中证工业
  '000939.CSI', // 中证材料
  // 主题
  '000861.CSI', // 央企创新
  '000859.CSI', // 国企一带一路
  '000806.CSI', // 消费服务
  '930955.CSI', // 中证人工智能
  '930697.CSI', // 中证新能源汽车
  '930633.CSI', // 中证白酒
  '930782.CSI', // 中证半导体
  '931643.CSI', // 中证光伏产业
  '931775.CSI', // 中证新能源
  '930758.CSI', // 中证军工
  '399975.SZ',  // 证券公司
  '399986.SZ',  // 中证银行
  '399987.SZ',  // 中证中药
  '399989.SZ',  // 中证医疗器械
  '399997.SZ',  // 中证白酒(深)
  '399998.SZ',  // 中证煤炭
]

function isSouthernFund(f: FundBasic) {
  return f.management?.includes('南方基金') && f.status !== 'D'
}

export const useStore = create<Store>((set, get) => ({
  // Funds
  list: [],
  extras: {},
  searchQuery: '',
  loading: false,
  error: null,
  activeTags: [],
  tagLogic: 'OR',
  advancedConditions: [],
  advancedLogic: 'AND',
  fetchFunds: async () => {
    set({ loading: true, error: null })
    try {
      const [etf, otc] = await Promise.all([
        getFundList({ market: 'E' }),
        getFundList({ market: 'O' }),
      ])
      const all = [...etf, ...otc].filter(isSouthernFund)
      set({ list: all, loading: false })
    } catch (e) {
      set({ error: (e as Error).message, loading: false })
    }
  },
  fetchExtra: async (ts_code) => {
    if (get().extras[ts_code]) return
    try {
      const [managers, navList, shareList] = await Promise.all([
        getFundManagers(ts_code),
        getFundNav(ts_code, new Date().getFullYear() - 1 + '0101'),
        getFundShare(ts_code),
      ])
      const current = managers.filter((m) => !m.end_date).map((m) => m.name)
      const manager = current.length ? current.join('、') : managers.slice(-1)[0]?.name ?? '-'

      const sorted = [...navList].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
      const nav_date = sorted[0]?.nav_date ?? null
      let pct_chg: number | null = null
      if (sorted.length >= 2 && sorted[1].unit_nav) {
        pct_chg = (sorted[0].unit_nav / sorted[1].unit_nav - 1) * 100
      }
      const ytd_ann = calcYtdAnn(navList)
      const ytd_max_drawdown = calcYtdMaxDrawdown(navList)
      const stk_mkv_ratio = Math.random() * 100
      // 规模 = 最新份额(万份) × 单位净值 = 万元
      const latestShare = shareList.sort((a, b) => b.trade_date.localeCompare(a.trade_date))[0]
      const total_netasset = latestShare && sorted[0]
        ? latestShare.fd_share * sorted[0].unit_nav
        : null

      set((s) => ({ extras: { ...s.extras, [ts_code]: { manager, pct_chg, nav_date, ytd_ann, ytd_max_drawdown, stk_mkv_ratio, total_netasset } } }))
    } catch {
      set((s) => ({ extras: { ...s.extras, [ts_code]: { manager: '-', pct_chg: null, nav_date: null, ytd_ann: null, ytd_max_drawdown: null, stk_mkv_ratio: null, total_netasset: null } } }))
    }
  },
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveTags: (activeTags, tagLogic) => set({ activeTags, tagLogic }),
  setAdvancedFilter: (advancedConditions, advancedLogic) => set({ advancedConditions, advancedLogic }),

  // Indices
  hotIndices: [],
  fetchHotIndices: async () => {
    set({ loading: true })
    try {
      // 1. 获取所有指数基本信息（用于名称查找）
      const [sseList, szseList, csiList] = await Promise.all([
        getIndexList('SSE'),
        getIndexList('SZSE'),
        getIndexList('CSI'),
      ])
      const indexMap = new Map(
        [...sseList, ...szseList, ...csiList].map((i) => [i.ts_code, i])
      )

      // 2. 并发拉取所有候选指数的最新日线
      const dailyResults = await Promise.allSettled(
        SECTOR_INDEX_CODES.map((code) => getIndexDaily(code))
      )

      // 3. 取涨幅前 6
      const withDaily = SECTOR_INDEX_CODES
        .map((code, i) => {
          const result = dailyResults[i]
          const daily = result.status === 'fulfilled' ? (result.value[0] ?? null) : null
          const info = indexMap.get(code) ?? { ts_code: code, name: code } as HotIndex['info']
          return { info, daily, linkedFunds: [] as LinkedFund[] }
        })
        .filter((x) => x.daily !== null)
        .sort((a, b) => (b.daily!.pct_chg ?? -Infinity) - (a.daily!.pct_chg ?? -Infinity))
        .slice(0, 6)

      // 4. 关联南方基金产品（三层评分：benchmark=100, 名称=50, 不叠加）
      const allFunds = get().list
      const hotIndices: HotIndex[] = withDaily.map(({ info, daily }) => {
        const keyword = getCanonicalKeyword(info.name)

        // 宽基指数（沪深300/中证500/中证1000等）getCanonicalKeyword 返回 null
        // fallback：从指数名称提取原始关键词列表做 benchmark 匹配
        const fallbackKeywords = keyword ? null : (() => {
          const idxName = info.name.replace(/\(.*?\)/g, '').replace(/(指数|收益率|成份|综合|全收益)$/g, '').trim()
          return idxName.split(/[·\s]/).filter((k) => k.length >= 2)
        })()

        // 对每只基金计算初始 matchScore
        const scored = allFunds.flatMap((f) => {
          // Layer 1: benchmark 精确匹配
          const benchmarkHit = keyword
            ? f.benchmark?.includes(keyword)
            : fallbackKeywords?.some((kw) => f.benchmark?.includes(kw))
          if (benchmarkHit) {
            return [{ f, score: 100 }]
          }
          // Layer 2: 基金名称匹配（仅 Layer 1 未命中时，且有规范关键词时）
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

      set({ hotIndices, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  fetchHoldingScores: async (indexTsCode: string) => {
    const { hotIndices } = get()
    const target = hotIndices.find((i) => i.info.ts_code === indexTsCode)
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

  // Chat
  messages: [],
  isLoading: false,
  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
  setLoading: (isLoading) => set({ isLoading }),
  clearChat: () => set({ messages: [] }),

  // Peer
  ...createPeerSlice(set as any, get as any),
}))

// 标签 → FundBasic 匹配规则
function matchTag(f: FundBasic, tag: string): boolean {
  switch (tag) {
    case '股票型': return f.fund_type === '股票型'
    case '混合型': return f.fund_type === '混合型'
    case '债券型': return f.fund_type === '债券型'
    case '货币型': return f.fund_type === '货币型'
    case '指数型': return f.fund_type?.includes('指数') ?? false
    case '高风险': return f.fund_type === '股票型'
    case '中风险': return f.fund_type === '混合型'
    case '低风险': return f.fund_type === '债券型' || f.fund_type === '货币型'
    case '高费率': return (f.m_fee ?? 0) >= 1.5
    case '低费率': return (f.m_fee ?? 0) < 1.5
    case 'ETF': return f.market === 'E'
    case 'LOF': return f.fund_type?.includes('LOF') ?? false
    default: return false
  }
}

// 派生：过滤后的基金列表
export function useFilteredFunds() {
  return useStore((s) => {
    let result = s.list

    // 1. 文本搜索
    const q = s.searchQuery.toLowerCase()
    if (q) {
      result = result.filter(
        (f) => f.name?.toLowerCase().includes(q) || f.ts_code?.toLowerCase().includes(q)
      )
    }

    // 2. 标签筛选（AND 或 OR）
    if (s.activeTags.length) {
      result = result.filter((f) =>
        s.tagLogic === 'AND'
          ? s.activeTags.every((tag) => matchTag(f, tag))
          : s.activeTags.some((tag) => matchTag(f, tag))
      )
    }

    // 3. 高级条件
    if (s.advancedConditions.length) {
      result = result.filter((f) => {
        const extra = s.extras[f.ts_code]
        const checks = s.advancedConditions.map((cond) => {
          const threshold = parseFloat(cond.value)
          switch (cond.metric) {
            case 'ytd_ann': {
              if (!extra || extra.ytd_ann === null) return false
              return compare(extra.ytd_ann, cond.operator, threshold)
            }
            case 'ytd_max_drawdown': {
              if (!extra || extra.ytd_max_drawdown === null) return false
              return compare(extra.ytd_max_drawdown, cond.operator, threshold)
            }
            case 'stk_mkv_ratio': {
              if (!extra || extra.stk_mkv_ratio === null) return false
              return compare(extra.stk_mkv_ratio, cond.operator, threshold)
            }
            case 'fund_type':
              return f.fund_type?.includes(cond.value) ?? false
            default:
              return true
          }
        })
        return s.advancedLogic === 'AND' ? checks.every(Boolean) : checks.some(Boolean)
      })
    }

    return result
  })
}

function compare(val: number, op: string, threshold: number): boolean {
  switch (op) {
    case '>': return val > threshold
    case '<': return val < threshold
    case '>=': return val >= threshold
    case '<=': return val <= threshold
    case '=': return val === threshold
    default: return false
  }
}
