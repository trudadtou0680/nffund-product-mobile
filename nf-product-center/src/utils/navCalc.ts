type NavPoint = { nav_date: string; unit_nav: number }

export function calcYtdAnn(navList: NavPoint[]): number | null {
  if (navList.length < 2) return null
  const sorted = [...navList].sort((a, b) => a.nav_date.localeCompare(b.nav_date))
  const latest = sorted[sorted.length - 1]
  const yearStart = new Date().getFullYear() + '0101'
  const base = sorted.find((n) => n.nav_date >= yearStart) ?? sorted[0]
  if (!base || base.unit_nav === 0) return null
  const days =
    (new Date(latest.nav_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')).getTime() -
      new Date(base.nav_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')).getTime()) /
    86400000
  if (days <= 0) return null
  return ((latest.unit_nav / base.unit_nav - 1) * 365 / days) * 100
}

export function calcYtdMaxDrawdown(navList: NavPoint[]): number | null {
  if (navList.length < 2) return null
  const yearStart = new Date().getFullYear() + '0101'
  const sorted = [...navList]
    .filter((n) => n.nav_date >= yearStart)
    .sort((a, b) => a.nav_date.localeCompare(b.nav_date))
  if (sorted.length < 2) return null
  let peak = sorted[0].unit_nav
  let maxDD = 0
  for (const { unit_nav } of sorted) {
    if (unit_nav > peak) peak = unit_nav
    const dd = peak > 0 ? (peak - unit_nav) / peak : 0
    if (dd > maxDD) maxDD = dd
  }
  return maxDD * 100
}

/** 计算夏普比率（年化），无风险利率默认 2.5% */
export function calcSharpe(navList: NavPoint[], riskFreeRate = 2.5): number | null {
  if (navList.length < 20) return null
  const sorted = [...navList].sort((a, b) => a.nav_date.localeCompare(b.nav_date))
  // 日收益率序列
  const dailyReturns: number[] = []
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1].unit_nav
    if (prev === 0) continue
    dailyReturns.push((sorted[i].unit_nav / prev - 1) * 100)
  }
  if (dailyReturns.length < 10) return null
  const mean = dailyReturns.reduce((s, r) => s + r, 0) / dailyReturns.length
  const variance = dailyReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / dailyReturns.length
  const stdDev = Math.sqrt(variance)
  if (stdDev === 0) return null
  // 年化
  const annMean = mean * 252
  const annStd = stdDev * Math.sqrt(252)
  return (annMean - riskFreeRate) / annStd
}

/** 计算成立以来年化收益率 */
export function calcInceptionAnn(navList: NavPoint[]): number | null {
  if (navList.length < 2) return null
  const sorted = [...navList].sort((a, b) => a.nav_date.localeCompare(b.nav_date))
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  if (first.unit_nav === 0) return null
  const days =
    (new Date(last.nav_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')).getTime() -
      new Date(first.nav_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')).getTime()) /
    86400000
  if (days <= 0) return null
  return ((last.unit_nav / first.unit_nav - 1) * 365 / days) * 100
}
