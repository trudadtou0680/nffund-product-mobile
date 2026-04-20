// src/components/peer/TopActiveEquity.tsx
import { useEffect, useState } from 'react'
import { getFundList, getFundNav } from '../../services/tushare'
import type { FundBasic, FundNav } from '../../types'

interface FundWithReturn {
  ts_code: string
  name: string
  pct_chg: number
}

// 主动权益：股票型或混合型，排除被动指数（invest_type 不含"被动"，且 benchmark 不像纯指数追踪）
function isActiveEquity(f: FundBasic): boolean {
  if (f.status === 'D') return false
  if (f.fund_type !== '股票型' && f.fund_type !== '混合型') return false
  if (f.market === 'E') return false // ETF 全排除
  const invest = f.invest_type ?? ''
  if (invest.includes('被动') || invest.includes('指数')) return false
  return true
}

function calcPctChg(navList: FundNav[]): number | null {
  const sorted = [...navList].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
  if (sorted.length < 2 || !sorted[1].unit_nav) return null
  return (sorted[0].unit_nav / sorted[1].unit_nav - 1) * 100
}

export default function TopActiveEquity() {
  const [items, setItems] = useState<FundWithReturn[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        // 拉全市场场外基金列表（主动权益主要在 O 市场）
        const otc = await getFundList({ market: 'O' })
        const candidates = otc.filter(isActiveEquity)

        // 随机采样最多 200 只，减少请求数（全量几千只不现实）
        const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, 200)

        // 并发拉最近 5 条净值
        const today = new Date()
        const weekAgo = new Date(today)
        weekAgo.setDate(today.getDate() - 7)
        const startDate = weekAgo.toISOString().slice(0, 10).replace(/-/g, '')

        const results = await Promise.allSettled(
          shuffled.map((f) => getFundNav(f.ts_code, startDate))
        )

        if (cancelled) return

        const withReturn: FundWithReturn[] = []
        shuffled.forEach((f, i) => {
          const r = results[i]
          if (r.status !== 'fulfilled') return
          const pct = calcPctChg(r.value)
          if (pct === null) return
          withReturn.push({ ts_code: f.ts_code, name: f.name, pct_chg: pct })
        })

        const top5 = withReturn
          .sort((a, b) => b.pct_chg - a.pct_chg)
          .slice(0, 5)

        if (!cancelled) { setItems(top5); setLoading(false) }
      } catch {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [])

  if (loading) {
    return (
      <div style={styles.wrap}>
        <div style={styles.header}>
          <span style={styles.bar} />
          <span style={styles.title}>主动权益日涨幅前5</span>
        </div>
        <div style={styles.loadingRow}>加载中...</div>
      </div>
    )
  }

  if (!items.length) return null

  return (
    <div style={styles.wrap}>
      <div style={styles.header}>
        <span style={styles.bar} />
        <span style={styles.title}>主动权益日涨幅前5</span>
        <span style={styles.hint}>全市场采样</span>
      </div>
      <div style={styles.scroll}>
        {items.map((item, i) => (
          <div key={item.ts_code} style={styles.card}>
            <div style={styles.rank}>#{i + 1}</div>
            <div style={styles.name}>{item.name.replace(/\s*[\(（].*?[\)）]\s*/g, '').trim()}</div>
            <div style={{
              ...styles.pct,
              color: item.pct_chg > 0 ? '#f04040' : item.pct_chg < 0 ? '#12b76a' : '#8898aa',
            }}>
              {item.pct_chg > 0 ? '+' : ''}{item.pct_chg.toFixed(2)}%
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    background: '#fff', borderRadius: 12,
    border: '1px solid #e8f0fe',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    padding: '12px 14px',
    marginBottom: 12,
  },
  header: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 },
  bar: {
    display: 'inline-block', width: 3, height: 13,
    background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2,
  },
  title: { fontSize: 14, fontWeight: 700, color: '#0d1f3c' },
  hint: { fontSize: 11, color: '#b0bec5', marginLeft: 2 },
  loadingRow: { fontSize: 13, color: '#b0bec5', padding: '4px 0' },
  scroll: { display: 'flex', gap: 8, overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 2 },
  card: {
    flexShrink: 0, flex: '1 0 auto',
    background: '#f4f8ff', borderRadius: 10,
    border: '1px solid #e8f0fe',
    padding: '8px 10px',
    display: 'flex', flexDirection: 'column' as const, gap: 4,
    minWidth: 100,
  },
  rank: { fontSize: 10, color: '#1677ff', fontWeight: 700 },
  name: {
    fontSize: 11, color: '#0d1f3c', fontWeight: 600,
    overflow: 'hidden', textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const,
    lineHeight: 1.4,
  },
  pct: { fontSize: 14, fontWeight: 700, fontFamily: "'DM Mono', monospace" },
}
