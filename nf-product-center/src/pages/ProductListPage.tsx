import { useEffect, useRef, useState } from 'react'
import { useStore, useFilteredFunds } from '../store'
import FundTable from '../components/fund/FundTable'
import TagBar from '../components/fund/TagBar'
import ScreeningModal from '../components/fund/ScreeningModal'
import type { FundBasic } from '../types'

const PREFETCH_COUNT = 20

export default function ProductListPage() {
  const {
    fetchFunds, loading, searchQuery, setSearchQuery, extras, fetchExtra,
    activeTags, tagLogic, setActiveTags,
    advancedConditions, advancedLogic, setAdvancedFilter,
    list,
  } = useStore()
  const funds = useFilteredFunds()
  const [showScreening, setShowScreening] = useState(false)
  const [sortedFunds, setSortedFunds] = useState<FundBasic[]>([])
  const [sorted, setSorted] = useState(false)
  const prefetchedRef = useRef(false)

  // 首次加载：主动预取前 PREFETCH_COUNT 只基金的 extras，以便初始排序准确
  useEffect(() => {
    if (prefetchedRef.current || list.length === 0) return
    prefetchedRef.current = true
    list.slice(0, PREFETCH_COUNT).forEach(f => fetchExtra(f.ts_code))
  }, [list, fetchExtra])

  // 过滤条件变化时重置排序
  const filterKey = [searchQuery, activeTags.join(','), tagLogic,
    advancedConditions.map(c => c.metric + c.operator + c.value).join(','), advancedLogic].join('|')
  const [lastFilterKey, setLastFilterKey] = useState(filterKey)
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey)
    setSorted(false)
    setSortedFunds(funds)
  }

  // 前 PREFETCH_COUNT 只（原始顺序）已加载 extras 的数量
  const prefetchTargets = list.slice(0, PREFETCH_COUNT)
  const prefetchLoadedCount = prefetchTargets.filter(f => extras[f.ts_code] !== undefined).length

  useEffect(() => {
    if (sorted) return
    if (funds.length === 0) return
    // 等预取目标全部加载完（或全部基金少于 PREFETCH_COUNT）后排序一次并锁定
    if (prefetchLoadedCount >= Math.min(list.length, PREFETCH_COUNT)) {
      setSortedFunds([...funds].sort((a, b) => {
        const pa = extras[a.ts_code]?.pct_chg ?? -Infinity
        const pb = extras[b.ts_code]?.pct_chg ?? -Infinity
        return pb - pa
      }))
      setSorted(true)
    }
  }, [prefetchLoadedCount, sorted, funds.length, list.length])

  // 排序前先展示原始列表
  const displayFunds = sorted ? sortedFunds : funds

  useEffect(() => { fetchFunds() }, [fetchFunds])

  const activeCount = advancedConditions.length

  return (
    <div style={styles.page}>
      {/* 搜索栏 */}
      <div style={styles.searchBar}>
        <input
          type="search"
          placeholder="搜索基金名称或代码..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={styles.input}
        />
        <span style={styles.count}>{displayFunds.length} 只</span>
        <button style={styles.filterBtn} onClick={() => setShowScreening(true)}>
          选品{activeCount > 0 ? <span style={styles.badge}>{activeCount}</span> : null}
        </button>
      </div>

      {/* 标签栏 */}
      <TagBar activeTags={activeTags} tagLogic={tagLogic} onChange={setActiveTags} />

      {/* 基金列表 */}
      <FundTable funds={displayFunds} loading={loading} extras={extras} onVisible={fetchExtra} />

      {/* 高级选品弹窗 */}
      <ScreeningModal
        visible={showScreening}
        conditions={advancedConditions}
        logic={advancedLogic}
        onApply={setAdvancedFilter}
        onClose={() => setShowScreening(false)}
      />
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { display: 'flex', flexDirection: 'column', gap: 10 },
  searchBar: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: '#fff', borderRadius: 12, padding: '8px 14px',
    boxShadow: '0 2px 10px rgba(22,119,255,0.08)',
    border: '1px solid #e8f0fe',
  },
  input: { flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', color: '#0d1f3c' },
  count: { fontSize: 12, color: '#8898aa', flexShrink: 0 },
  filterBtn: {
    position: 'relative',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    border: 'none', borderRadius: 8, padding: '5px 12px',
    fontSize: 13, color: '#fff', cursor: 'pointer', flexShrink: 0,
    fontWeight: 600,
    boxShadow: '0 2px 8px rgba(22,119,255,0.25)',
  },
  badge: { position: 'absolute', top: -4, right: -4, background: '#e8a020', color: '#fff', borderRadius: 10, fontSize: 10, padding: '1px 4px', lineHeight: 1.4 },
}
