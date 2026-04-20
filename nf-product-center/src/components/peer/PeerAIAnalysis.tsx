// src/components/peer/PeerAIAnalysis.tsx
import { useState, useEffect } from 'react'
import { sendAnalysisMessage } from '../../services/claude'
import type { PeerFund, PoolFundExtra } from '../../types/peer'

interface Props {
  poolName: string
  funds: PeerFund[]
  extras: Record<string, PoolFundExtra>
  autoStart?: boolean
}

function buildPrompt(poolName: string, funds: PeerFund[], extras: Record<string, PoolFundExtra>): string {
  const southernFunds = funds.filter((f) => f.isSouthern)
  const otherFunds = funds.filter((f) => !f.isSouthern)

  const fundSummary = (f: PeerFund) => {
    const e = extras[f.ts_code]
    const scale = e?.total_netasset != null ? `规模${(e.total_netasset / 10000).toFixed(2)}亿` : ''
    const ytd = e?.ytd_ann != null ? `今年以来${e.ytd_ann > 0 ? '+' : ''}${e.ytd_ann.toFixed(2)}%` : ''
    const dd = e?.ytd_max_drawdown != null ? `最大回撤${e.ytd_max_drawdown.toFixed(2)}%` : ''
    return `${f.name}（${[scale, ytd, dd].filter(Boolean).join('，')}）`
  }

  let prompt = `同业池「${poolName}」包含以下产品：\n`
  if (southernFunds.length > 0) {
    prompt += `\n【南方基金产品】\n${southernFunds.map(fundSummary).join('\n')}\n`
  }
  if (otherFunds.length > 0) {
    prompt += `\n【同业产品】\n${otherFunds.map(fundSummary).join('\n')}\n`
  }

  if (southernFunds.length > 0) {
    prompt += '\n请用150字以内分析各产品表现，重点评价南方基金产品的竞争优势和不足，给出客观专业的结论。'
  } else {
    prompt += '\n请用150字以内对以上产品进行客观对比分析，指出各产品的优劣势。'
  }

  return prompt
}

export default function PeerAIAnalysis({ poolName, funds, extras, autoStart }: Props) {
  const [expanded, setExpanded] = useState(!!autoStart)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runAnalysis = async () => {
    setLoading(true)
    setError(null)
    try {
      const prompt = buildPrompt(poolName, funds, extras)
      const text = await sendAnalysisMessage(prompt)
      setResult(text)
    } catch {
      setError('AI 分析生成失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (autoStart) runAnalysis()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleExpand = async () => {
    if (expanded) { setExpanded(false); return }
    setExpanded(true)
    if (result) return
    await runAnalysis()
  }

  return (
    <div style={styles.wrap}>
      <button style={styles.trigger} onClick={handleExpand}>
        <span style={styles.triggerIcon}>◎</span>
        <span style={styles.triggerText}>AI 智能分析</span>
        {funds.filter((f) => f.isSouthern).length > 0 && (
          <span style={styles.southernHint}>以南方产品为主视角</span>
        )}
        <span style={styles.arrow}>{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div style={styles.content}>
          {loading && (
            <div style={styles.loading}>
              <span style={styles.loadingDot} />
              AI 分析生成中...
            </div>
          )}
          {error && <div style={styles.error}>{error}</div>}
          {result && <div style={styles.result}>{result}</div>}
        </div>
      )}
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
  trigger: {
    width: '100%', display: 'flex', alignItems: 'center', gap: 6,
    padding: '12px 14px', background: 'none', border: 'none',
    cursor: 'pointer', textAlign: 'left' as const,
  },
  triggerIcon: { fontSize: 16, color: '#1677ff' },
  triggerText: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', flex: 1 },
  southernHint: {
    fontSize: 11, color: '#1677ff',
    background: '#e8f4ff', padding: '2px 7px', borderRadius: 10,
  },
  arrow: { fontSize: 11, color: '#8898aa' },
  content: { padding: '0 14px 14px', borderTop: '1px solid #f0f6ff' },
  loading: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '12px 0', color: '#8898aa', fontSize: 13,
  },
  loadingDot: {
    width: 8, height: 8, borderRadius: '50%',
    background: '#1677ff',
  },
  error: { padding: '12px 0', fontSize: 13, color: '#f04040' },
  result: {
    paddingTop: 12, fontSize: 13, color: '#0d1f3c',
    lineHeight: 1.7, whiteSpace: 'pre-wrap' as const,
  },
}
