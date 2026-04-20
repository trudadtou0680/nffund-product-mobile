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
