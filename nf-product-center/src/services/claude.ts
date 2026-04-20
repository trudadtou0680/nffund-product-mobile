// 百炼 API（OpenAI 兼容格式）
const API_KEY = import.meta.env.VITE_BAILIAN_API_KEY as string
const MODEL = 'qwen3.5-plus'

export const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_funds',
      description: '按关键词搜索基金产品列表，返回匹配的基金基本信息',
      parameters: {
        type: 'object',
        properties: {
          keyword: { type: 'string', description: '搜索关键词，如基金名称或代码' },
          market: { type: 'string', description: '市场类型：E=ETF, O=LOF，默认E', enum: ['E', 'O'] },
        },
        required: ['keyword'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_fund_detail',
      description: '根据基金代码获取基金详细信息',
      parameters: {
        type: 'object',
        properties: {
          ts_code: { type: 'string', description: '基金代码，如 510300.SH' },
        },
        required: ['ts_code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_fund_nav',
      description: '获取基金净值历史数据',
      parameters: {
        type: 'object',
        properties: {
          ts_code: { type: 'string', description: '基金代码' },
          start_date: { type: 'string', description: '开始日期，格式 YYYYMMDD' },
          end_date: { type: 'string', description: '结束日期，格式 YYYYMMDD' },
        },
        required: ['ts_code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_index_data',
      description: '获取指数行情数据',
      parameters: {
        type: 'object',
        properties: {
          ts_code: { type: 'string', description: '指数代码，如 000300.SH' },
          trade_date: { type: 'string', description: '交易日期，格式 YYYYMMDD，不填则取最新' },
        },
        required: ['ts_code'],
      },
    },
  },
]

export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export interface DSMessage {
  role: 'user' | 'assistant' | 'tool' | 'system'
  content: string | null
  tool_calls?: ToolCall[]
  tool_call_id?: string
}

export interface DSResponse {
  choices: Array<{
    message: DSMessage
    finish_reason: string
  }>
}

export async function sendMessage(messages: DSMessage[]): Promise<DSResponse> {
  const res = await fetch('/bailian/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: '你是南方基金产品管理系统的AI助手，服务于内部投研和产品人员。你精通公募基金、证券投资、宏观经济、市场行情、行业分析、政策解读、资产配置等领域，能够回答一切与证券投资及金融市场相关的专业问题。请用中文回答，回答简洁专业、有据可依。所有回复必须使用 Markdown 格式，合理使用标题、加粗、列表等结构化输出。' },
        ...messages,
      ],
      tools: TOOLS,
      tool_choice: 'auto',
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`百炼 API error: ${res.status} ${err}`)
  }

  return res.json()
}

/**
 * 同业分析专用 AI 接口（无 Tushare 工具注入，无流式，同步返回文本）
 * 与 sendMessage 完全独立，避免工具调用污染
 */
export async function sendAnalysisMessage(prompt: string): Promise<string> {
  const res = await fetch('/bailian/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content: '你是南方基金产品管理系统的专业分析助手，请用简洁专业的中文回答，不超过200字。所有回复必须使用 Markdown 格式。',
        },
        { role: 'user', content: prompt },
      ],
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`百炼 API error: ${res.status} ${err}`)
  }

  const data = await res.json()
  return (data.choices?.[0]?.message?.content as string) ?? ''
}
