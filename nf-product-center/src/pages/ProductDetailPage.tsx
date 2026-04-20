import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getFundBasic, getFundNav, getFundManagers, getFundShare } from '../services/tushare'
import type { FundBasic, FundNav, FundManager } from '../types'
import FundDetail from '../components/fund/FundDetail'
import { calcYtdAnn, calcYtdMaxDrawdown } from '../utils/navCalc'
export default function ProductDetailPage() {
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const [fund, setFund] = useState<FundBasic | null>(null)
  const [navHistory, setNavHistory] = useState<FundNav[]>([])
  const [managers, setManagers] = useState<FundManager[]>([])
  const [manager, setManager] = useState('-')
  const [pct_chg, setPctChg] = useState<number | null>(null)
  const [ytd_ann, setYtdAnn] = useState<number | null>(null)
  const [ytd_max_drawdown, setYtdMaxDrawdown] = useState<number | null>(null)
  const [total_netasset, setTotalNetasset] = useState<number | null>(null)
  const [nav_date, setNavDate] = useState<string | null>(null)
  // 规模历史：[ { date, scale } ]（万元）
  const [scaleHistory, setScaleHistory] = useState<{ date: string; scale: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showManagerModal, setShowManagerModal] = useState(false)

  useEffect(() => {
    if (!code) return
    setLoading(true)
    const yearAgo = String(new Date().getFullYear() - 1) + '0101'
    Promise.all([
      getFundBasic(code),
      getFundNav(code, yearAgo),
      getFundManagers(code),
      getFundShare(code),
    ]).then(([f, nav, mgrs, shares]) => {
      setFund(f)
      setManagers(mgrs)
      const sorted = [...nav].sort((a, b) => b.nav_date.localeCompare(a.nav_date))
      setNavHistory(sorted)
      if (sorted.length >= 2 && sorted[1].unit_nav) {
        setPctChg((sorted[0].unit_nav / sorted[1].unit_nav - 1) * 100)
      }
      setYtdAnn(calcYtdAnn(sorted))
      setYtdMaxDrawdown(calcYtdMaxDrawdown(sorted))
      setNavDate(sorted[0]?.nav_date ?? null)

      const current = mgrs.filter((m) => !m.end_date).map((m) => m.name)
      setManager(current.length ? current.join('、') : mgrs.slice(-1)[0]?.name ?? '-')

      // 规模历史：用份额 × 单位净值，取最近12个月数据（月末最后一条）
      const navMap = new Map(sorted.map((n) => [n.nav_date, n.unit_nav]))
      // shares 按日期降序
      const sortedShares = [...shares].sort((a, b) => b.trade_date.localeCompare(a.trade_date))

      // 最新规模
      const latestShare = sortedShares[0]
      const latestNav = sorted[0]
      if (latestShare && latestNav) {
        setTotalNetasset(latestShare.fd_share * latestNav.unit_nav)
      }

      // 月末抽样（每月取最后一条份额记录）
      const monthMap = new Map<string, typeof sortedShares[0]>()
      sortedShares.forEach((s) => {
        const ym = s.trade_date.slice(0, 6)
        if (!monthMap.has(ym)) monthMap.set(ym, s)
      })
      const history = Array.from(monthMap.values())
        .slice(0, 13)
        .reverse()
        .map((s) => {
          // 找最近的净值
          const unitNav = navMap.get(s.trade_date) ?? sorted.find((n) => n.nav_date <= s.trade_date)?.unit_nav ?? null
          if (!unitNav) return null
          return { date: s.trade_date.slice(0, 6), scale: (s.fd_share * unitNav) / 10000 } // 亿元
        })
        .filter(Boolean) as { date: string; scale: number }[]
      setScaleHistory(history)
    }).catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [code])

  if (loading) return <div style={styles.center}>加载中...</div>
  if (error) return <div style={styles.center}>加载失败：{error}</div>
  if (!fund) return <div style={styles.center}>未找到该产品</div>

  return (
    <div style={styles.container}>
      <button onClick={() => navigate(-1)} style={styles.back}>← 返回</button>
      <div style={styles.titleRow}>
        <h1 style={styles.title}>{fund.name}</h1>
        <button style={styles.managerBtn} onClick={() => setShowManagerModal(true)}>
          {manager || '-'}
        </button>
      </div>
      <FundDetail
        fund={fund}
        navHistory={navHistory}
        managers={managers}
        manager={manager}
        pct_chg={pct_chg}
        nav_date={nav_date}
        ytd_ann={ytd_ann}
        ytd_max_drawdown={ytd_max_drawdown}
        total_netasset={total_netasset}
        scaleHistory={scaleHistory}
        showManagerModal={showManagerModal}
        onManagerModalClose={() => setShowManagerModal(false)}
      />
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: { display: 'flex', flexDirection: 'column', gap: 12 },
  back: {
    background: 'none', border: 'none', cursor: 'pointer', fontSize: 13,
    alignSelf: 'flex-start', padding: '4px 0',
    color: '#1677ff', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4,
  },
  titleRow: {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
  },
  title: { fontSize: 17, fontWeight: 700, color: '#0d1f3c', lineHeight: 1.4, flex: 1, margin: 0 },
  managerBtn: {
    flexShrink: 0,
    background: '#f0f6ff', border: '1px solid #c8dbff',
    borderRadius: 16, padding: '4px 10px',
    fontSize: 12, fontWeight: 600, color: '#1677ff',
    cursor: 'pointer', whiteSpace: 'nowrap' as const,
  },
  center: { textAlign: 'center', padding: 60, color: '#8898aa' },
}
