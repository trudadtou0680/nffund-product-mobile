import { useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import type { ChatMessage, ContentBlock, FundListBlock, PKBlock } from '../../types'
import { useChat } from '../../hooks/useChat'
import MessageInput from './MessageInput'

interface Props {
  expanded?: boolean
  onExpand?: () => void
  onCollapse?: () => void
}

function FundCards({ block }: { block: FundListBlock }) {
  const navigate = useNavigate()
  return (
    <div style={fcStyles.wrap}>
      {block.funds.map((f) => (
        <div
          key={f.ts_code}
          style={fcStyles.card}
          onClick={() => navigate(`/products/${f.ts_code}`)}
        >
          <div style={fcStyles.name}>{f.name}</div>
          <div style={fcStyles.meta}>
            <span style={fcStyles.code}>{f.ts_code.split('.')[0]}</span>
            {f.fund_type && <span style={fcStyles.tag}>{f.fund_type}</span>}
          </div>
          {f.pct_chg != null && (
            <div style={{ ...fcStyles.pct, color: f.pct_chg > 0 ? '#f04040' : f.pct_chg < 0 ? '#12b76a' : '#8898aa' }}>
              {f.pct_chg > 0 ? '+' : ''}{f.pct_chg.toFixed(2)}%
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function PKButton({ block }: { block: PKBlock }) {
  const navigate = useNavigate()
  const handlePK = () => {
    const codes = block.funds.map((f) => f.ts_code).join(',')
    navigate(`/pk?codes=${codes}`)
  }
  return (
    <div style={pkStyles.wrap}>
      <div style={pkStyles.label}>以下产品可发起 PK 对比：</div>
      <div style={pkStyles.names}>
        {block.funds.map((f, i) => (
          <span key={f.ts_code} style={pkStyles.name}>
            {i > 0 && <span style={pkStyles.vs}>vs</span>}
            {f.name}
          </span>
        ))}
      </div>
      <button style={pkStyles.btn} onClick={handlePK}>
        🆚 发起产品 PK
      </button>
    </div>
  )
}

function renderBlock(block: ContentBlock, i: number) {
  if (block.type === 'text') return (
    <div key={i} style={mdStyles.wrap}>
      <ReactMarkdown
        components={{
          p: ({ children }) => <p style={mdStyles.p}>{children}</p>,
          strong: ({ children }) => <strong style={mdStyles.strong}>{children}</strong>,
          ul: ({ children }) => <ul style={mdStyles.ul}>{children}</ul>,
          ol: ({ children }) => <ol style={mdStyles.ol}>{children}</ol>,
          li: ({ children }) => <li style={mdStyles.li}>{children}</li>,
          h1: ({ children }) => <h1 style={mdStyles.h}>{children}</h1>,
          h2: ({ children }) => <h2 style={mdStyles.h}>{children}</h2>,
          h3: ({ children }) => <h3 style={{ ...mdStyles.h, fontSize: 13 }}>{children}</h3>,
          code: ({ children }) => <code style={mdStyles.code}>{children}</code>,
          blockquote: ({ children }) => <blockquote style={mdStyles.blockquote}>{children}</blockquote>,
          hr: () => <hr style={mdStyles.hr} />,
        }}
      >
        {block.text}
      </ReactMarkdown>
    </div>
  )
  if (block.type === 'fund_list') return <FundCards key={i} block={block as FundListBlock} />
  if (block.type === 'pk_block') return <PKButton key={i} block={block as PKBlock} />
  return null
}

function renderContent(content: ChatMessage['content']) {
  if (typeof content === 'string') {
    return (
      <div style={mdStyles.wrap}>
        <ReactMarkdown
          components={{
            p: ({ children }) => <p style={mdStyles.p}>{children}</p>,
            strong: ({ children }) => <strong style={mdStyles.strong}>{children}</strong>,
            ul: ({ children }) => <ul style={mdStyles.ul}>{children}</ul>,
            ol: ({ children }) => <ol style={mdStyles.ol}>{children}</ol>,
            li: ({ children }) => <li style={mdStyles.li}>{children}</li>,
            h1: ({ children }) => <h1 style={mdStyles.h}>{children}</h1>,
            h2: ({ children }) => <h2 style={mdStyles.h}>{children}</h2>,
            h3: ({ children }) => <h3 style={{ ...mdStyles.h, fontSize: 13 }}>{children}</h3>,
            code: ({ children }) => <code style={mdStyles.code}>{children}</code>,
            blockquote: ({ children }) => <blockquote style={mdStyles.blockquote}>{children}</blockquote>,
            hr: () => <hr style={mdStyles.hr} />,
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    )
  }
  if (Array.isArray(content)) return <>{content.map((b, i) => renderBlock(b as ContentBlock, i))}</>
  return null
}

export default function ChatBox({ expanded, onExpand, onCollapse }: Props) {
  const { messages, isLoading, sendMessage, clearChat } = useChat()
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const containerStyle: React.CSSProperties = expanded
    ? {
        position: 'fixed',
        top: 0,
        left: '50%',
        transform: 'translateX(-50%)',
        width: '100%', maxWidth: 375,
        height: '100%',
        zIndex: 300,
        display: 'flex', flexDirection: 'column',
        background: '#fff',
        borderRadius: 0,
      }
    : {
        display: 'flex', flexDirection: 'column',
        height: '100%',
        background: '#fff',
        borderRadius: 14,
        boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
        border: '1px solid #e8f0fe',
        overflow: 'hidden',
      }

  return (
    <div style={containerStyle}>
      <div style={styles.header}>
        <span style={styles.title}>
          <span style={styles.titleDot} />
          AI 智能问答
        </span>
        <div style={styles.headerActions}>
          {expanded && (
            <button style={styles.collapseBtn} onClick={onCollapse}>收起 ↓</button>
          )}
          <button onClick={clearChat} style={styles.clearBtn}>清空</button>
        </div>
      </div>

      <div style={styles.messageArea}>
        {messages.length === 0 && (
          <div style={styles.welcome}>
            <div style={styles.welcomeAvatar}>🤖</div>
            <div style={styles.welcomeBubble}>
              你好！我是产品小助手，快来向我提问吧～
              <div style={styles.welcomeHints}>
                <span style={styles.hint}>公募基金</span>
                <span style={styles.hint}>宏观分析</span>
                <span style={styles.hint}>市场行情</span>
                <span style={styles.hint}>政策解读</span>
              </div>
            </div>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{ ...styles.bubble, ...(msg.role === 'user' ? styles.userBubble : styles.aiBubble) }}>
            <div style={styles.text}>{renderContent(msg.content)}</div>
          </div>
        ))}
        {isLoading && (
          <div style={{ ...styles.bubble, ...styles.aiBubble }}>
            <div style={styles.thinking}>思考中...</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <MessageInput onSend={sendMessage} disabled={isLoading} onFocus={onExpand} />
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '12px 16px', flexShrink: 0,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
  },
  title: { fontSize: 14, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 },
  titleDot: { width: 7, height: 7, borderRadius: '50%', background: '#e8a020', display: 'inline-block' },
  headerActions: { display: 'flex', alignItems: 'center', gap: 6 },
  collapseBtn: {
    fontSize: 12, color: '#fff',
    background: 'rgba(255,255,255,0.2)', border: 'none',
    borderRadius: 12, padding: '2px 10px', cursor: 'pointer',
  },
  clearBtn: { fontSize: 12, color: 'rgba(255,255,255,0.75)', background: 'none', border: '1px solid rgba(255,255,255,0.3)', borderRadius: 12, padding: '2px 10px', cursor: 'pointer' },
  messageArea: { flex: 1, overflowY: 'auto', padding: '14px 14px', display: 'flex', flexDirection: 'column', gap: 10 },
  welcome: { display: 'flex', alignItems: 'flex-start', gap: 8 },
  welcomeAvatar: { fontSize: 22, flexShrink: 0, marginTop: 2 },
  welcomeBubble: {
    background: '#fff', border: '1px solid #e8f0fe',
    boxShadow: '0 1px 4px rgba(22,119,255,0.06)',
    borderRadius: 12, padding: '10px 13px',
    fontSize: 13, color: '#0d1f3c', lineHeight: 1.7,
  },
  welcomeHints: { display: 'flex', gap: 6, flexWrap: 'wrap' as const, marginTop: 8 },
  hint: { fontSize: 11, padding: '2px 8px', borderRadius: 10, background: '#f0f6ff', color: '#1677ff', border: '1px solid #c8dbff' },
  bubble: { maxWidth: '88%', padding: '9px 13px', borderRadius: 12 },
  userBubble: {
    alignSelf: 'flex-end',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    color: '#fff',
    boxShadow: '0 2px 8px rgba(22,119,255,0.25)',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    background: '#fff', color: '#0d1f3c',
    border: '1px solid #e8f0fe',
    boxShadow: '0 1px 4px rgba(22,119,255,0.06)',
    maxWidth: '94%',
  },
  text: { fontSize: 13, lineHeight: 1.7 },
  thinking: { fontSize: 13, color: '#8898aa', fontStyle: 'italic' },
}

const mdStyles: Record<string, React.CSSProperties> = {
  wrap: { fontSize: 13, lineHeight: 1.7, color: 'inherit' },
  p: { margin: '0 0 6px 0' },
  strong: { fontWeight: 700, color: '#0d1f3c' },
  ul: { margin: '4px 0 6px 0', paddingLeft: 18 },
  ol: { margin: '4px 0 6px 0', paddingLeft: 18 },
  li: { marginBottom: 3 },
  h: { fontSize: 14, fontWeight: 700, color: '#0d1f3c', margin: '8px 0 4px 0' },
  code: {
    fontFamily: "'DM Mono', monospace",
    background: '#f0f6ff', color: '#1677ff',
    padding: '1px 5px', borderRadius: 4, fontSize: 12,
  },
  blockquote: {
    margin: '6px 0', paddingLeft: 10,
    borderLeft: '3px solid #c8dbff', color: '#8898aa',
  },
  hr: { border: 'none', borderTop: '1px solid #e8f0fe', margin: '8px 0' },
}

const fcStyles: Record<string, React.CSSProperties> = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 },
  card: {
    background: '#f4f8ff', borderRadius: 10,
    border: '1px solid #e8f0fe', borderLeft: '3px solid #1677ff',
    padding: '8px 10px', cursor: 'pointer',
  },
  name: { fontSize: 12, fontWeight: 600, color: '#0d1f3c', marginBottom: 4 },
  meta: { display: 'flex', alignItems: 'center', gap: 6 },
  code: { fontSize: 11, color: '#8898aa', fontFamily: "'DM Mono', monospace" },
  tag: { fontSize: 10, padding: '1px 6px', borderRadius: 4, background: '#e8f0fe', color: '#1677ff' },
  pct: { fontSize: 13, fontWeight: 700, fontFamily: "'DM Mono', monospace", marginTop: 4 },
}

const pkStyles: Record<string, React.CSSProperties> = {
  wrap: {
    marginTop: 10, background: '#fff8ed',
    border: '1px solid #f5d78e', borderRadius: 10,
    padding: '10px 12px',
  },
  label: { fontSize: 11, color: '#8898aa', marginBottom: 6 },
  names: { display: 'flex', alignItems: 'center', flexWrap: 'wrap' as const, gap: 4, marginBottom: 8 },
  name: { fontSize: 12, color: '#0d1f3c', fontWeight: 600 },
  vs: { fontSize: 10, color: '#e8a020', margin: '0 4px', fontWeight: 700 },
  btn: {
    width: '100%', padding: '8px 0',
    background: 'linear-gradient(135deg, #e8a020, #f5c842)',
    color: '#fff', border: 'none', borderRadius: 16,
    fontSize: 13, fontWeight: 700, cursor: 'pointer',
  },
}
