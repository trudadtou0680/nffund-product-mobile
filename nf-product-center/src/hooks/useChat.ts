import { useStore } from '../store'
import { sendMessage, type DSMessage } from '../services/claude'
import { getFundList, getFundBasic, getFundNav, getIndexDaily } from '../services/tushare'
import type { ChatMessage, FundListBlock, PKBlock } from '../types'

// 判断是否南方基金（暂保留供后续使用）
// function isSouthern(name: string): boolean { return name?.includes('南方') ?? false }

async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ text: string; blocks?: (FundListBlock | PKBlock)[] }> {
  try {
    if (name === 'search_funds') {
      const keyword = (args.keyword as string) ?? ''
      const [etf, otc] = await Promise.all([
        getFundList({ market: 'E' }),
        getFundList({ market: 'O' }),
      ])
      const all = [...etf, ...otc]
      const matched = all
        .filter((f) => f.name?.includes(keyword) || f.ts_code?.includes(keyword))
        .slice(0, 10)
      if (!matched.length) return { text: '未找到匹配的基金产品' }
      const funds = matched.map((f) => ({
        ts_code: f.ts_code,
        name: f.name,
        fund_type: f.fund_type,
        pct_chg: null,
      }))
      // 判断是否含有多只可 PK 的产品
      const pkBlock: PKBlock | null = funds.length >= 2
        ? { type: 'pk_block', funds: funds.slice(0, 4).map((f) => ({ ts_code: f.ts_code, name: f.name })) }
        : null
      return {
        text: matched.map((f) => `${f.ts_code} ${f.name} (${f.fund_type})`).join('\n'),
        blocks: pkBlock
          ? [{ type: 'fund_list', funds } as FundListBlock, pkBlock]
          : [{ type: 'fund_list', funds } as FundListBlock],
      }
    }

    if (name === 'get_fund_detail') {
      const fund = await getFundBasic(args.ts_code as string)
      if (!fund) return { text: '未找到该基金' }
      const fundBlock: FundListBlock = {
        type: 'fund_list',
        funds: [{ ts_code: fund.ts_code, name: fund.name, fund_type: fund.fund_type }],
      }
      return { text: JSON.stringify(fund, null, 2), blocks: [fundBlock] }
    }

    if (name === 'get_fund_nav') {
      const navList = await getFundNav(
        args.ts_code as string,
        args.start_date as string | undefined,
        args.end_date as string | undefined
      )
      if (!navList.length) return { text: '暂无净值数据' }
      const latest = navList[0]
      return {
        text: `最新净值日期：${latest.nav_date}，单位净值：${latest.unit_nav}，累计净值：${latest.accum_nav}`,
      }
    }

    if (name === 'get_index_data') {
      const dailyList = await getIndexDaily(
        args.ts_code as string,
        args.trade_date as string | undefined
      )
      if (!dailyList.length) return { text: '暂无指数数据' }
      const d = dailyList[0]
      return {
        text: `${d.ts_code} 日期：${d.trade_date}，收盘：${d.close}，涨跌幅：${d.pct_chg?.toFixed(2)}%`,
      }
    }

    return { text: '未知工具' }
  } catch (e) {
    return { text: `工具调用失败：${(e as Error).message}` }
  }
}

// 从 AI 回复文本中提取南方产品代码（格式如 110022.OF 或 159940.SZ）
function extractFundCodes(text: string): string[] {
  const matches = text.match(/\d{6}\.[A-Z]{2,3}/g) ?? []
  return [...new Set(matches)]
}

function toDSMessages(messages: ChatMessage[]): DSMessage[] {
  return messages
    .filter((m) => typeof m.content === 'string')
    .map((m) => ({
      role: m.role as DSMessage['role'],
      content: m.content as string,
    }))
}

export function useChat() {
  const { messages, isLoading, addMessage, setLoading, clearChat } = useStore()

  const sendUserMessage = async (text: string) => {
    if (isLoading) return

    const userMsg: ChatMessage = { role: 'user', content: text }
    addMessage(userMsg)
    setLoading(true)

    const history: DSMessage[] = [...toDSMessages(messages), { role: 'user', content: text }]

    // 判断用户意图关键词
    const wantsPK = /pk|对比|比较|哪个好|哪只好|PK/i.test(text)

    try {
      // 收集所有工具调用产生的 blocks
      const allBlocks: (FundListBlock | PKBlock)[] = []

      while (true) {
        const response = await sendMessage(history)
        const choice = response.choices[0]
        const msg = choice.message

        history.push(msg)

        if (choice.finish_reason !== 'tool_calls' || !msg.tool_calls?.length) {
          const finalText = msg.content ?? ''

          // 从最终回复中提取基金代码，生成卡片
          const codes = extractFundCodes(finalText)
          if (codes.length > 0 && allBlocks.length === 0) {
            const fundBlock: FundListBlock = {
              type: 'fund_list',
              funds: codes.map((code) => ({ ts_code: code, name: code })),
            }
            allBlocks.push(fundBlock)
            if (codes.length >= 2 && wantsPK) {
              allBlocks.push({
                type: 'pk_block',
                funds: codes.slice(0, 4).map((code) => ({ ts_code: code, name: code })),
              })
            }
          }

          // 若有南方基金意图且工具已找到产品，补充 PK 块
          if (wantsPK && allBlocks.some((b) => b.type === 'fund_list')) {
            const listBlock = allBlocks.find((b) => b.type === 'fund_list') as FundListBlock | undefined
            if (listBlock && listBlock.funds.length >= 2 && !allBlocks.some((b) => b.type === 'pk_block')) {
              allBlocks.push({
                type: 'pk_block',
                funds: listBlock.funds.slice(0, 4).map((f) => ({ ts_code: f.ts_code, name: f.name })),
              })
            }
          }

          const content = allBlocks.length > 0
            ? [{ type: 'text' as const, text: finalText }, ...allBlocks]
            : finalText
          addMessage({ role: 'assistant', content })
          break
        }

        // 执行工具
        const toolResults: DSMessage[] = await Promise.all(
          msg.tool_calls.map(async (tc) => {
            let args: Record<string, unknown> = {}
            try { args = JSON.parse(tc.function.arguments) } catch { /* ignore */ }
            const { text: resultText, blocks } = await executeTool(tc.function.name, args)
            if (blocks) allBlocks.push(...blocks)
            return { role: 'tool' as const, content: resultText, tool_call_id: tc.id }
          })
        )

        history.push(...toolResults)
      }
    } catch (e) {
      addMessage({ role: 'assistant', content: `出错了：${(e as Error).message}` })
    } finally {
      setLoading(false)
    }
  }

  return { messages, isLoading, sendMessage: sendUserMessage, clearChat }
}
