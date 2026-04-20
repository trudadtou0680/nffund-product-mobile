// src/components/peer/PeerCompareTable.tsx
import type { PeerFund, PoolFundExtra } from '../../types/peer'

interface Props {
  funds: PeerFund[]
  extras: Record<string, PoolFundExtra>
}

function fmtScale(val: number | null | undefined): string {
  if (val == null) return '-'
  if (val >= 10000) return (val / 10000).toFixed(2) + '亿'
  return val.toFixed(0) + '万'
}

function fmtPct(val: number | null | undefined): string {
  if (val == null) return '-'
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toFixed(2)}%`
}

function fmtDate(val: string | null | undefined): string {
  if (!val || val.length < 8) return '-'
  return `${val.slice(0, 4)}/${val.slice(4, 6)}/${val.slice(6, 8)}`
}

function fmtFee(val: number | null | undefined): string {
  if (val == null) return '-'
  return `${val.toFixed(2)}%`
}

function pctColor(val: number | null | undefined): string {
  if (val == null) return '#0d1f3c'
  if (val > 0) return '#f04040'
  if (val < 0) return '#12b76a'
  return '#0d1f3c'
}

// 排名：越大越好 → 降序；越小越好 → 升序（最大回撤）
function buildRankMap(
  funds: PeerFund[],
  extras: Record<string, PoolFundExtra>,
  key: 'scale' | 'ytd_ann' | 'ytd_max_drawdown',
): Record<string, number> {
  const getValue = (f: PeerFund): number | null => {
    const e = extras[f.ts_code]
    if (key === 'scale') return e?.total_netasset ?? null
    if (key === 'ytd_ann') return e?.ytd_ann ?? null
    if (key === 'ytd_max_drawdown') return e?.ytd_max_drawdown ?? null
    return null
  }
  // 规模/今年以来：降序（大=好）；最大回撤：升序（小=好，越小回撤越低）
  const desc = key !== 'ytd_max_drawdown'
  const sorted = [...funds].sort((a, b) => {
    const va = getValue(a)
    const vb = getValue(b)
    if (va !== null && vb !== null) return desc ? vb - va : va - vb
    if (va !== null) return -1
    if (vb !== null) return 1
    return 0
  })
  const map: Record<string, number> = {}
  sorted.forEach((f, i) => { map[f.ts_code] = i + 1 })
  return map
}

const COLS = [
  { label: '规模', key: 'scale' as const },
  { label: '今年以来', key: 'ytd_ann' as const },
  { label: '最大回撤', key: 'ytd_max_drawdown' as const },
  { label: '申购费', key: 'm_fee' as const },
  { label: '赎回费', key: 'c_fee' as const },
  { label: '成立日期', key: 'found_date' as const },
  { label: '管理人', key: 'management' as const },
  { label: '基金经理', key: 'manager' as const },
  { label: '托管人', key: 'custodian' as const },
]

type ColKey = typeof COLS[number]['key']
const RANKED_COLS = new Set<ColKey>(['scale', 'ytd_ann', 'ytd_max_drawdown'])
const TEXT_COLS = new Set<ColKey>(['management', 'manager', 'custodian', 'found_date'])

const NAME_W = 100
const COL_W = 76
const TEXT_COL_W = 100

export default function PeerCompareTable({ funds, extras }: Props) {
  if (funds.length === 0) return null

  const total = funds.length
  const rankMaps: Partial<Record<ColKey, Record<string, number>>> = {
    scale: buildRankMap(funds, extras, 'scale'),
    ytd_ann: buildRankMap(funds, extras, 'ytd_ann'),
    ytd_max_drawdown: buildRankMap(funds, extras, 'ytd_max_drawdown'),
  }

  const getCellContent = (col: ColKey, fund: PeerFund) => {
    const e = extras[fund.ts_code]
    let value = '-'
    let color = '#0d1f3c'
    let hasData = false

    switch (col) {
      case 'scale':
        value = fmtScale(e?.total_netasset)
        hasData = e?.total_netasset != null
        break
      case 'ytd_ann':
        value = fmtPct(e?.ytd_ann)
        color = pctColor(e?.ytd_ann)
        hasData = e?.ytd_ann != null
        break
      case 'ytd_max_drawdown':
        value = e?.ytd_max_drawdown != null ? `${e.ytd_max_drawdown.toFixed(2)}%` : '-'
        color = e?.ytd_max_drawdown != null ? '#f04040' : '#0d1f3c'
        hasData = e?.ytd_max_drawdown != null
        break
      case 'm_fee':
        value = fmtFee(fund.m_fee)
        break
      case 'c_fee':
        value = fmtFee(fund.c_fee)
        break
      case 'found_date':
        value = fmtDate(fund.found_date)
        break
      case 'management':
        value = fund.management || '-'
        break
      case 'manager':
        value = e?.manager || '-'
        break
      case 'custodian':
        value = fund.custodian || '-'
        break
    }

    const rank = RANKED_COLS.has(col) ? rankMaps[col]?.[fund.ts_code] : undefined
    const isFirst = rank === 1
    const showRank = rank != null && hasData

    return { value, color, showRank, rank, isFirst }
  }

  return (
    <div style={styles.wrap}>
      <div style={styles.tableWrap}>
        {/* 固定左侧：产品名列 */}
        <div style={styles.nameCol}>
          {/* 空白表头角 */}
          <div style={styles.nameHeader} />
          {funds.map((fund) => (
            <div
              key={fund.ts_code}
              style={{
                ...styles.nameCell,
                ...(fund.isSouthern ? styles.nameCellSouthern : {}),
              }}
            >
              {fund.isSouthern && <span style={styles.southernDot} />}
              <span style={styles.nameText} title={fund.name}>{fund.name}</span>
            </div>
          ))}
        </div>

        {/* 横滑：指标列 */}
        <div style={styles.scrollArea}>
          {COLS.map((col) => (
            <div key={col.key} style={{ ...styles.colWrap, width: TEXT_COLS.has(col.key) ? TEXT_COL_W : COL_W, minWidth: TEXT_COLS.has(col.key) ? TEXT_COL_W : COL_W }}>
              <div style={styles.colHeader}>{col.label}</div>
              {funds.map((fund) => {
                const { value, color, showRank, rank, isFirst } = getCellContent(col.key, fund)
                return (
                  <div
                    key={fund.ts_code}
                    style={{
                      ...styles.dataCell,
                      ...(TEXT_COLS.has(col.key) ? styles.dataCellText : {}),
                      ...(fund.isSouthern ? styles.dataCellSouthern : {}),
                    }}
                  >
                    <span style={{ color }}>{value}</span>
                    {showRank && (
                      <span style={{ ...styles.rankTag, ...(isFirst ? styles.rankTagFirst : {}) }}>
                        #{rank}/{total}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    overflow: 'hidden',
  },
  tableWrap: {
    display: 'flex',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
  },
  // 固定左侧产品名列
  nameCol: {
    width: NAME_W, minWidth: NAME_W, flexShrink: 0,
    borderRight: '1px solid #e8f0fe',
    background: '#f8fbff',
    position: 'sticky' as const, left: 0, zIndex: 1,
  },
  nameHeader: {
    height: 36, borderBottom: '1px solid #e8f0fe',
  },
  nameCell: {
    height: 52, display: 'flex', alignItems: 'center',
    padding: '0 8px', gap: 4,
    borderBottom: '1px solid #f0f6ff',
  },
  nameCellSouthern: {
    background: '#eef5ff', borderLeft: '2px solid #1677ff',
  },
  southernDot: {
    width: 5, height: 5, borderRadius: '50%',
    background: '#1677ff', flexShrink: 0, display: 'inline-block',
  },
  nameText: {
    fontSize: 11, color: '#0d1f3c', fontWeight: 600,
    overflow: 'hidden', textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const, lineHeight: 1.4,
  },
  // 横滑指标列区域
  scrollArea: { display: 'flex', flex: 1 },
  colWrap: { width: COL_W, minWidth: COL_W, flexShrink: 0 },
  colHeader: {
    height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 11, color: '#8898aa', fontWeight: 600,
    background: '#f8fbff', borderBottom: '1px solid #e8f0fe',
    borderRight: '1px solid #f0f6ff',
  },
  dataCell: {
    height: 52, display: 'flex', flexDirection: 'column' as const,
    alignItems: 'center', justifyContent: 'center', gap: 3,
    fontSize: 12, fontFamily: "'DM Mono', monospace",
    borderBottom: '1px solid #f0f6ff',
    borderRight: '1px solid #f0f6ff',
  },
  dataCellSouthern: { background: '#f4f8ff' },
  dataCellText: {
    fontFamily: 'inherit',
    fontSize: 11,
    justifyContent: 'center' as const,
    textAlign: 'center' as const,
    padding: '4px 6px',
    whiteSpace: 'normal' as const,
    lineHeight: 1.4,
    height: 'auto' as const,
    minHeight: 52,
  },
  rankTag: {
    fontSize: 10, padding: '1px 5px', borderRadius: 8,
    background: '#f0f6ff', color: '#1677ff', fontWeight: 600,
    fontFamily: 'inherit',
  },
  rankTagFirst: {
    background: '#fff8ed', color: '#e8a020',
  },
}
