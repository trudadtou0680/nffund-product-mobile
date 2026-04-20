// src/components/peer/CompetitorRecommend.tsx
import { useState, useEffect } from 'react'
import { useStore } from '../../store'
import type { FundIndexEntry, PeerFund, CompetitorResult } from '../../types/peer'

interface Props {
  southernFund: FundIndexEntry
  selected: PeerFund[]
  onAdd: (fund: FundIndexEntry) => void
}

function extractNameKeywords(name: string): string[] {
  return name
    .replace(/南方|北方|华夏|易方达|广发|嘉实|富国|汇添富|工银|建信/g, '')
    .replace(/(ETF|LOF|[A-Z]|\d+月|增强|指数|联接)$/g, '')
    .split(/[\s·]/)
    .filter((k) => k.length >= 2)
}

function calcLocalScore(target: FundIndexEntry, candidate: FundIndexEntry): CompetitorResult {
  let score = 0
  const reasons: string[] = []

  if (target.benchmark && candidate.benchmark) {
    const targetKeywords = target.benchmark.split(/[，,、\s]/).filter((k) => k.length >= 4)
    const hit = targetKeywords.some(
      (kw) => candidate.benchmark.includes(kw) || target.benchmark.includes(kw.slice(0, 4))
    )
    if (hit) { score += 40; reasons.push('跟踪同一指数') }
  }

  if (target.fund_type && candidate.fund_type === target.fund_type) {
    score += 15; reasons.push('同一基金类型')
  } else if (target.fund_type && candidate.fund_type && target.fund_type.slice(0, 2) === candidate.fund_type.slice(0, 2)) {
    score += 8; reasons.push('同类基金')
  }

  const targetKws = extractNameKeywords(target.name)
  const candidateKws = extractNameKeywords(candidate.name)
  if (targetKws.length > 0) {
    const hits = targetKws.filter((kw) => candidateKws.some((ck) => ck.includes(kw) || kw.includes(ck)))
    if (hits.length > 0) {
      score += Math.round((hits.length / targetKws.length) * 15)
      reasons.push(`名称相似（${hits.join('/')}）`)
    }
  }

  return { fund: candidate, score, reasons }
}

export default function CompetitorRecommend({ southernFund, selected, onAdd }: Props) {
  const { searchFunds } = useStore()
  const [results, setResults] = useState<CompetitorResult[]>([])
  const [loading, setLoading] = useState(true)
  const selectedCodes = new Set(selected.map((f) => f.ts_code))

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setResults([])

    ;(async () => {
      const keywords = extractNameKeywords(southernFund.name)
      const kw = keywords[0] ?? southernFund.fund_type ?? ''
      const candidates = await searchFunds(kw, { fund_type: southernFund.fund_type })

      if (cancelled) return

      const filtered = candidates.filter(
        (c) => c.ts_code !== southernFund.ts_code && !selectedCodes.has(c.ts_code) && !c.management?.includes('南方基金')
      )

      const scored = filtered
        .map((c) => calcLocalScore(southernFund, c))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)

      setLoading(false)
      if (!cancelled) setResults(scored)
    })()

    return () => { cancelled = true }
  }, [southernFund.ts_code]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={styles.wrap}>
      <div style={styles.header}>
        <span style={styles.headerBar} />
        <span style={styles.headerText}>智能竞品推荐</span>
        <span style={styles.headerSub}>基于「{southernFund.name}」</span>
      </div>
      {loading && <div style={styles.tip}>分析中...</div>}
      {!loading && results.length === 0 && <div style={styles.tip}>暂未找到合适竞品</div>}
      {results.map((r) => (
        <div key={r.fund.ts_code} style={styles.item}>
          <div style={styles.itemLeft}>
            <div style={styles.fundName}>{r.fund.name}</div>
            <div style={styles.reasons}>
              {r.reasons.map((reason) => <span key={reason} style={styles.tag}>{reason}</span>)}
            </div>
          </div>
          <div style={styles.itemRight}>
            <div style={styles.scoreBar}>
              <div style={{ ...styles.scoreFill, width: `${r.score}%` }} />
            </div>
            <button style={styles.addBtn} onClick={() => onAdd(r.fund)}>加入</button>
          </div>
        </div>
      ))}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: { background: '#f4f8ff', borderRadius: 10, padding: '10px 12px', marginTop: 8 },
  header: { display: 'flex', alignItems: 'center', gap: 5, marginBottom: 10 },
  headerBar: { display: 'inline-block', width: 3, height: 12, background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2, flexShrink: 0 },
  headerText: { fontSize: 13, fontWeight: 700, color: '#0d1f3c' },
  headerSub: { fontSize: 11, color: '#8898aa', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const },
  tip: { fontSize: 12, color: '#8898aa', textAlign: 'center', padding: '8px 0' },
  item: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #e8f0fe' },
  itemLeft: { flex: 1, marginRight: 8 },
  fundName: { fontSize: 12, color: '#0d1f3c', fontWeight: 500, marginBottom: 4 },
  reasons: { display: 'flex', gap: 4, flexWrap: 'wrap' as const },
  tag: { fontSize: 10, padding: '1px 6px', borderRadius: 10, background: '#fff8ed', color: '#e8a020', border: '1px solid #f5d78e' },
  itemRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  scoreBar: { width: 40, height: 3, background: '#e8f0fe', borderRadius: 2, overflow: 'hidden' },
  scoreFill: { height: '100%', background: 'linear-gradient(90deg, #1677ff, #0ea5e9)', borderRadius: 2, transition: 'width 0.3s' },
  addBtn: { background: 'linear-gradient(135deg, #1677ff, #0ea5e9)', color: '#fff', border: 'none', borderRadius: 12, padding: '3px 10px', fontSize: 11, cursor: 'pointer' },
}
