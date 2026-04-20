// src/store/peerSlice.ts
// ⚠️ 禁止导入 './index'（会造成循环依赖）
import { nanoid } from 'nanoid'
import { getFundList, getFundNav, getFundShare, getFundManagers } from '../services/tushare'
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

/** 判断是否为南方基金产品（预留） */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function isSouthernFund(f: FundBasic | FundIndexEntry): boolean {
  return f.management?.includes('南方基金') ?? false
}
// above function reserved for future use; suppress lint
void isSouthernFund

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
          const [navList, shareList, managerList] = await Promise.all([
            getFundNav(f.ts_code, startOfYear),
            getFundShare(f.ts_code),
            getFundManagers(f.ts_code),
          ])
          const sorted = [...navList].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
          const latestShare = shareList.sort((a, b) => b.trade_date.localeCompare(a.trade_date))[0]
          const latestNav = sorted[0]

          const total_netasset = latestShare && latestNav
            ? latestShare.fd_share * latestNav.unit_nav
            : null

          const currentManagers = managerList
            .filter((m) => !m.end_date)
            .map((m) => m.name)
            .join('、')

          return {
            ts_code: f.ts_code,
            total_netasset,
            fd_share: latestShare?.fd_share ?? null,
            ytd_ann: calcYtdAnn(navList),
            ytd_max_drawdown: calcYtdMaxDrawdown(navList),
            nav_date: sorted[0]?.nav_date ?? null,
            manager: currentManagers || null,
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
            manager: null,
          }
        }
      })

      set((s) => ({ poolExtras: { ...s.poolExtras, [poolId]: extras } }))
    },
  }
}
