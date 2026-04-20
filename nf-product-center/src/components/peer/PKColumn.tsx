// src/components/peer/PKColumn.tsx
import type { FundBasic, FundPortfolio, FundDiv } from '../../types'
import type { FundFeeItem } from '../../services/tushare'
import type { PoolFundExtra } from '../../types/peer'

interface Props {
  fund: FundBasic
  extra: PoolFundExtra | undefined
  sharpe: number | null
  portfolio: FundPortfolio[] | null
  divs: FundDiv[] | null
  fees: FundFeeItem[] | null
  stockNames: Record<string, string>
  isSouthern: boolean
  colWidth: number
}

function fmtScale(val: number | null | undefined): string {
  if (val == null) return '-'
  if (val >= 10000) return (val / 10000).toFixed(2) + '亿'
  return val.toFixed(0) + '万'
}

function fmtDate(val: string | null | undefined): string {
  if (!val || val.length < 8) return '-'
  return `${val.slice(0, 4)}/${val.slice(4, 6)}/${val.slice(6, 8)}`
}

function fmtAmt(val: number | null | undefined): string {
  if (val == null) return ''
  if (val >= 10000) return `${(val / 10000).toFixed(0)}万元以上`
  if (val > 0) return `${val.toFixed(0)}元以上`
  return ''
}

function getLatestPortfolio(portfolio: FundPortfolio[]): { items: FundPortfolio[]; date: string } {
  if (!portfolio.length) return { items: [], date: '' }
  const latest = portfolio.reduce((a, b) => a.end_date > b.end_date ? a : b).end_date
  const items = portfolio.filter((p) => p.end_date === latest)
    .sort((a, b) => (b.stk_mkv_ratio ?? 0) - (a.stk_mkv_ratio ?? 0))
    .slice(0, 10)
  const date = `${latest.slice(0, 4)}Q${Math.ceil(Number(latest.slice(4, 6)) / 3)}`
  return { items, date }
}

export default function PKColumn({ fund, extra, sharpe, portfolio, divs, fees, stockNames, isSouthern, colWidth }: Props) {
  const { items: portfolioItems, date: portfolioDate } = portfolio
    ? getLatestPortfolio(portfolio)
    : { items: [], date: '' }

  const recentDivs = divs
    ? [...divs]
        .filter((d) => d.div_proc === '实施')
        .sort((a, b) => (b.ex_date ?? '').localeCompare(a.ex_date ?? ''))
        .slice(0, 6)
    : []

  // 申购费阶梯（fee_type = 'P'）
  const purchaseFees = fees?.filter((f) => f.fee_type === 'P') ?? []
  // 赎回费阶梯（fee_type = 'R'）
  const redeemFees = fees?.filter((f) => f.fee_type === 'R') ?? []

  const headerBg = isSouthern ? 'linear-gradient(135deg, #1677ff, #0ea5e9)' : '#f8fbff'
  const headerColor = isSouthern ? '#fff' : '#0d1f3c'

  return (
    <div style={{ width: colWidth, minWidth: colWidth, flexShrink: 0 }}>
      {/* ① 基本信息 */}
      <div style={{ ...styles.section, background: headerBg }}>
        <div style={{ ...styles.fundName, color: headerColor }}>{fund.name}</div>
        <div style={{ ...styles.metaRow, color: isSouthern ? 'rgba(255,255,255,0.8)' : '#8898aa' }}>
          {fund.management}
        </div>
        <div style={{ ...styles.metaRow, color: isSouthern ? 'rgba(255,255,255,0.8)' : '#8898aa' }}>
          托管：{fund.custodian || '-'}
        </div>
        <div style={styles.dataGrid}>
          <DataItem label="规模" value={fmtScale(extra?.total_netasset)} light={isSouthern} />
          <DataItem label="份额(亿份)" value={extra?.fd_share != null ? (extra.fd_share / 10000).toFixed(2) : '-'} light={isSouthern} />
          <DataItem label="成立日期" value={fmtDate(fund.found_date)} light={isSouthern} />
          <DataItem label="基金类型" value={fund.fund_type || '-'} light={isSouthern} />
        </div>
      </div>

      {/* 风险控制 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>风险控制</div>
        <FeeRow label="最大回撤" value={extra?.ytd_max_drawdown != null ? `${extra.ytd_max_drawdown.toFixed(2)}%` : '-'} valueColor="#12b76a" />
        <FeeRow label="夏普比率" value={sharpe != null ? sharpe.toFixed(2) : '-'} />
      </div>

      {/* ④ 持仓情况 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>
          持仓前十{portfolioDate ? `（${portfolioDate}）` : ''}
        </div>
        {portfolio === null ? (
          <div style={styles.tip}>加载中...</div>
        ) : portfolioItems.length === 0 ? (
          <div style={styles.tip}>暂无持仓数据</div>
        ) : (
          portfolioItems.map((p, i) => {
            const name = stockNames[p.symbol] ?? p.symbol.split('.')[0]
            return (
              <div key={p.symbol} style={styles.holdingRow}>
                <span style={styles.holdingRank}>{i + 1}</span>
                <span style={styles.holdingName}>{name}</span>
                <span style={styles.holdingRatio}>
                  {p.stk_mkv_ratio != null ? `${p.stk_mkv_ratio.toFixed(1)}%` : '-'}
                </span>
              </div>
            )
          })
        )}
      </div>

      {/* ⑤ 费率信息 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>费率信息</div>
        <FeeRow label="管理费率" value={fund.m_fee != null ? `${fund.m_fee.toFixed(2)}%` : '-'} />
        <FeeRow label="托管费率" value={fund.c_fee != null ? `${fund.c_fee.toFixed(2)}%` : '-'} />
        {fees === null ? null : fees.length === 0 ? (
          <>
            <FeeRow label="申购费" value={fund.m_fee != null ? `${fund.m_fee.toFixed(2)}%` : '-'} />
            <FeeRow label="赎回费" value="-" />
          </>
        ) : (
          <>
            {purchaseFees.length > 0 ? (
              <>
                <div style={styles.feeSubLabel}>申购费</div>
                {purchaseFees.map((f, i) => (
                  <FeeRow
                    key={i}
                    label={fmtAmt(f.min_amt) || '标准'}
                    value={f.fee_rate != null ? `${f.fee_rate.toFixed(2)}%` : (f.fee_desc ?? '-')}
                  />
                ))}
              </>
            ) : (
              <FeeRow label="申购费" value={'-'} />
            )}
            {redeemFees.length > 0 ? (
              <>
                <div style={styles.feeSubLabel}>赎回费</div>
                {redeemFees.map((f, i) => (
                  <FeeRow
                    key={i}
                    label={fmtAmt(f.min_amt) || '标准'}
                    value={f.fee_rate != null ? `${f.fee_rate.toFixed(2)}%` : (f.fee_desc ?? '-')}
                  />
                ))}
              </>
            ) : (
              <FeeRow label="赎回费" value={'-'} />
            )}
          </>
        )}
      </div>

      {/* ⑥ 分红信息 */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>近期分红</div>
        {divs === null ? (
          <div style={styles.tip}>加载中...</div>
        ) : recentDivs.length === 0 ? (
          <div style={styles.tip}>暂无分红记录</div>
        ) : (
          recentDivs.map((d, i) => (
            <div key={d.ex_date || d.ann_date || i} style={styles.divRow}>
              <span style={styles.divDate}>{fmtDate(d.ex_date)}</span>
              <span style={styles.divAmount}>
                {d.div_cash != null ? `¥${d.div_cash.toFixed(4)}/份` : '-'}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function DataItem({ label, value, light, color }: { label: string; value: string; light: boolean; color?: string }) {
  return (
    <div style={styles.dataItem}>
      <div style={{ ...styles.dataLabel, color: light ? 'rgba(255,255,255,0.7)' : '#8898aa' }}>{label}</div>
      <div style={{ ...styles.dataValue, color: color ?? (light ? '#fff' : '#0d1f3c') }}>{value}</div>
    </div>
  )
}

function FeeRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div style={styles.feeRow}>
      <span style={styles.feeLabel}>{label}</span>
      <span style={{ ...styles.feeValue, ...(valueColor ? { color: valueColor } : {}) }}>{value}</span>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  section: { padding: '12px 10px', borderBottom: '6px solid #f0f6ff' },
  fundName: { fontSize: 13, fontWeight: 700, lineHeight: 1.4, marginBottom: 4, wordBreak: 'break-all' as const },
  metaRow: { fontSize: 11, marginBottom: 2 },
  dataGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 8 },
  dataItem: {},
  dataLabel: { fontSize: 10, marginBottom: 2 },
  dataValue: { fontSize: 12, fontWeight: 600, fontFamily: "'DM Mono', monospace" },
  sectionLabel: { fontSize: 12, fontWeight: 700, color: '#0d1f3c', marginBottom: 6 },
  feeSubLabel: { fontSize: 11, color: '#8898aa', marginTop: 6, marginBottom: 2 },
  tip: { fontSize: 12, color: '#b0bec5', padding: '4px 0' },
  holdingRow: { display: 'flex', alignItems: 'center', gap: 4, padding: '4px 0', borderBottom: '1px solid #f0f6ff', fontSize: 11 },
  holdingRank: { color: '#8898aa', width: 14, textAlign: 'center' as const, flexShrink: 0 },
  holdingName: { flex: 1, color: '#0d1f3c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const },
  holdingRatio: { color: '#1677ff', flexShrink: 0 },
  feeRow: { display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12, borderBottom: '1px solid #f0f6ff' },
  feeLabel: { color: '#8898aa' },
  feeValue: { color: '#0d1f3c', fontFamily: "'DM Mono', monospace" },
  divRow: { display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12, borderBottom: '1px solid #f0f6ff' },
  divDate: { color: '#8898aa' },
  divAmount: { color: '#0d1f3c', fontFamily: "'DM Mono', monospace" },
}
