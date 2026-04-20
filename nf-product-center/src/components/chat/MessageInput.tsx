import { useState, type KeyboardEvent } from 'react'

interface Props {
  onSend: (text: string) => void
  disabled?: boolean
  onFocus?: () => void
}

export default function MessageInput({ onSend, disabled, onFocus }: Props) {
  const [value, setValue] = useState('')

  const handleSend = () => {
    const text = value.trim()
    if (!text || disabled) return
    onSend(text)
    setValue('')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div style={styles.container}>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={onFocus}
        placeholder=""
        disabled={disabled}
        rows={1}
        style={styles.textarea}
      />
      <button onClick={handleSend} disabled={disabled || !value.trim()} style={styles.btn}>
        发送
      </button>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: { display: 'flex', gap: 8, padding: '10px 12px', borderTop: '1px solid #e8f0fe', alignItems: 'flex-end', background: '#f8fbff' },
  textarea: {
    flex: 1, resize: 'none',
    border: '1.5px solid #c8dbff', borderRadius: 20,
    padding: '8px 14px', fontSize: 13, outline: 'none',
    fontFamily: 'inherit', background: '#fff',
    color: '#0d1f3c',
    transition: 'border-color 0.2s',
    lineHeight: '1.4',
    overflowY: 'hidden' as const,
  },
  btn: {
    padding: '8px 18px',
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    color: '#fff', border: 'none', borderRadius: 20,
    cursor: 'pointer', fontSize: 13, fontWeight: 600,
    whiteSpace: 'nowrap', flexShrink: 0,
    boxShadow: '0 2px 8px rgba(22,119,255,0.3)',
  },
}
