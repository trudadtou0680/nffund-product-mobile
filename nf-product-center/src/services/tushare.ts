import type { FundBasic, FundNav, FundManager, FundPortfolio, FundDiv, IndexInfo, IndexDaily, TushareResponse } from '../types'

const TOKEN = import.meta.env.VITE_TUSHARE_TOKEN as string

async function post<T>(api_name: string, params: Record<string, unknown>, fields?: string[]): Promise<T[]> {
  const body: Record<string, unknown> = { api_name, token: TOKEN, params }
  if (fields) body.fields = fields.join(',')

  const res = await fetch('/tushare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const json: TushareResponse = await res.json()
  if (json.code !== 0) throw new Error(json.msg || 'Tushare API error')

  const { fields: cols, items } = json.data
  return items.map((row) => {
    const obj: Record<string, unknown> = {}
    cols.forEach((col, i) => { obj[col] = row[i] })
    return obj as T
  })
}

export async function getFundList(params: { market?: string; status?: string; limit?: number } = {}): Promise<FundBasic[]> {
  const { market, ...rest } = params
  return post<FundBasic>('fund_basic', { market: market ?? 'E', ...rest })
}

export async function getFundBasic(ts_code: string): Promise<FundBasic | null> {
  const list = await post<FundBasic>('fund_basic', { ts_code })
  return list[0] ?? null
}

export async function getFundNav(ts_code: string, start_date?: string, end_date?: string): Promise<FundNav[]> {
  return post<FundNav>('fund_nav', { ts_code, start_date, end_date }, ['ts_code', 'nav_date', 'unit_nav', 'accum_nav', 'net_asset', 'total_netasset', 'adj_nav'])
}

export async function getFundManagers(ts_code: string): Promise<FundManager[]> {
  return post<FundManager>('fund_manager', { ts_code }, ['ts_code', 'name', 'begin_date', 'end_date'])
}

export async function getFundPortfolio(ts_code: string): Promise<FundPortfolio[]> {
  return post<FundPortfolio>('fund_portfolio', { ts_code }, ['ts_code', 'ann_date', 'end_date', 'symbol', 'mkv', 'amount', 'stk_mkv_ratio', 'stk_float_ratio'])
}

export async function getFundDiv(ts_code: string): Promise<FundDiv[]> {
  return post<FundDiv>('fund_div', { ts_code }, ['ts_code', 'ann_date', 'base_date', 'div_proc', 'ex_date', 'pay_date', 'div_cash', 'base_unit'])
}

export interface FundFeeItem {
  ts_code: string
  fee_type: string
  min_amt: number | null
  max_amt: number | null
  fee_rate: number | null
  fee_desc: string | null
}

// Tushare 暂无独立费率接口，返回空数组占位
export async function getFundFee(_ts_code: string): Promise<FundFeeItem[]> {
  return []
}

export interface StockBasicItem {
  ts_code: string
  name: string
}

export async function getStockNames(symbols: string[]): Promise<Record<string, string>> {
  if (!symbols.length) return {}
  try {
    const list = await post<StockBasicItem>('stock_basic', { ts_code: symbols.join(',') }, ['ts_code', 'name'])
    const map: Record<string, string> = {}
    list.forEach((s) => { map[s.ts_code] = s.name })
    return map
  } catch {
    return {}
  }
}

export async function getFundShare(ts_code: string): Promise<{ ts_code: string; trade_date: string; fd_share: number }[]> {
  return post('fund_share', { ts_code }, ['ts_code', 'trade_date', 'fd_share'])
}

export async function getIndexList(market?: string): Promise<IndexInfo[]> {
  return post<IndexInfo>('index_basic', { market: market ?? 'SSE' })
}

export async function getIndexDaily(ts_code: string, trade_date?: string): Promise<IndexDaily[]> {
  return post<IndexDaily>('index_daily', { ts_code, trade_date })
}
