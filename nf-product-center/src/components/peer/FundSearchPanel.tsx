// src/components/peer/FundSearchPanel.tsx
import { useState, useEffect, useRef } from 'react'
import { useStore } from '../../store'
import type { FundIndexEntry, PeerFund, SearchFilters } from '../../types/peer'

interface Props {
  selected: PeerFund[]
  onToggle: (fund: FundIndexEntry) => void
}

const FUND_TYPES = ['股票型', '混合型', '债券型', '货币型', 'ETF联接']

export default function FundSearchPanel({ selected, onToggle }: Props) {
  const { searchFunds, indexReady, indexBuilding } = useStore()
  const [keyword, setKeyword] = useState('')
  const [results, setResults] = useState<FundIndexEntry[]>([])
  const [filters, setFilters] = useState<SearchFilters>({})
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelledRef = useRef(false)

  const selectedCodes = new Set(selected.map((f) => f.ts_code))

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!keyword.trim() && Object.values(filters).every((v) => !v)) {
      setResults([])
      return
    }
    cancelledRef.current = false
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await searchFunds(keyword, filters)
        if (!cancelledRef.current) setResults(res.slice(0, 30))
      } finally {
        if (!cancelledRef.current) setLoading(false)
      }
    }, 300)
    return () => {
      cancelledRef.current = true
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [keyword, filters]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggle = (fund: FundIndexEntry) => {
    onToggle(fund)
  }

  return (
    <div style={styles.wrap}>
      <div style={styles.searchRow}>
        <input
          style={styles.input}
          placeholder="搜索基金名称或代码..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          autoFocus
        />
        {indexBuilding && <span style={styles.indexTip}>索引构建中...</span>}
      </div>

      <div style={styles.filterRow}>
        {FUND_TYPES.map((t) => (
          <button
            key={t}
            style={{ ...styles.chip, ...(filters.fund_type === t ? styles.chipActive : {}) }}
            onClick={() => setFilters((f) => ({ ...f, fund_type: f.fund_type === t ? undefined : t }))}
          >
            {t}
          </button>
        ))}
        {Object.values(filters).some(Boolean) && (
          <button style={styles.clearChip} onClick={() => setFilters({})}>清除</button>
        )}
      </div>

      {!indexReady && !indexBuilding && keyword.trim() && (
        <div style={styles.tip}>基金索引加载中，请稍候...</div>
      )}

      <div style={styles.list}>
        {loading && <div style={styles.tip}>搜索中...</div>}
        {!loading && results.length === 0 && keyword.trim() && (
          <div style={styles.tip}>未找到相关基金</div>
        )}
        {results.map((fund) => {
          const checked = selectedCodes.has(fund.ts_code)
          const isSouthern = fund.management?.includes('南方基金')
          return (
            <div
              key={fund.ts_code}
              style={{ ...styles.item, ...(checked ? styles.itemChecked : {}) }}
              onClick={() => handleToggle(fund)}
            >
              <div style={styles.itemLeft}>
                <div style={styles.fundName}>
                  {isSouthern && <span style={styles.southernDot} />}
                  {fund.name}
                </div>
                <div style={styles.fundMeta}>
                  {fund.ts_code} · {fund.management}
                </div>
              </div>
              <div style={{ ...styles.check, ...(checked ? styles.checkActive : {}) }}>
                {checked ? '✓' : ''}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 },
  searchRow: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 },
  input: {
    flex: 1, padding: '8px 12px', fontSize: 14,
    border: '1.5px solid #c8dbff', borderRadius: 10,
    outline: 'none', color: '#0d1f3c', background: '#fff',
  },
  indexTip: { fontSize: 11, color: '#b0bec5', flexShrink: 0 },
  filterRow: {
    display: 'flex', gap: 6, overflowX: 'auto',
    WebkitOverflowScrolling: 'touch', paddingBottom: 4, marginBottom: 8,
    flexShrink: 0,
  },
  chip: {
    flexShrink: 0, padding: '4px 10px', fontSize: 12,
    border: '1px solid #c8dbff', borderRadius: 14,
    background: '#f0f6ff', color: '#1677ff', cursor: 'pointer',
  },
  chipActive: {
    background: '#1677ff', color: '#fff', border: '1px solid #1677ff',
  },
  clearChip: {
    flexShrink: 0, padding: '4px 10px', fontSize: 12,
    border: '1px solid #f5d78e', borderRadius: 14,
    background: '#fff8ed', color: '#e8a020', cursor: 'pointer',
  },
  tip: { color: '#8898aa', fontSize: 13, textAlign: 'center', padding: '16px 0' },
  list: { flex: 1, overflowY: 'auto' },
  item: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '10px 0', borderBottom: '1px solid #f0f6ff', cursor: 'pointer',
  },
  itemChecked: { background: '#f4f8ff', borderRadius: 8, padding: '10px 6px' },
  itemLeft: { flex: 1, marginRight: 10 },
  fundName: {
    fontSize: 13, color: '#0d1f3c', fontWeight: 500,
    display: 'flex', alignItems: 'center', gap: 4,
    marginBottom: 2,
  },
  southernDot: {
    width: 6, height: 6, borderRadius: '50%',
    background: '#1677ff', flexShrink: 0,
    display: 'inline-block',
  },
  fundMeta: { fontSize: 11, color: '#8898aa' },
  check: {
    width: 20, height: 20, borderRadius: '50%',
    border: '1.5px solid #c8dbff', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, color: '#fff',
  },
  checkActive: { background: '#1677ff', border: '1.5px solid #1677ff' },
}
