import { useEffect, useState } from 'react'
import { useStore } from '../store'
import ChatBox from '../components/chat/ChatBox'
import IndexWidget from '../components/index/IndexWidget'

export default function HomePage() {
  const { hotIndices, fetchHotIndices, fetchFunds, list, loading } = useStore()
  const [chatExpanded, setChatExpanded] = useState(false)

  useEffect(() => {
    if (!list.length) {
      fetchFunds().then(() => fetchHotIndices())
    } else {
      fetchHotIndices()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={styles.page}>
      {/* 热门指数 */}
      <div style={styles.section}>
        <div style={styles.sectionHeader}>
          <span style={styles.sectionTitle}>
            <span style={{ display: 'inline-block', width: 3, height: 14, background: 'linear-gradient(180deg,#1677ff,#0ea5e9)', borderRadius: 2 }} />
            热门指数
          </span>
        </div>
        {loading && !hotIndices.length ? (
          <div style={styles.loading}>加载中...</div>
        ) : (
          <div style={styles.indexScroll}>
            {hotIndices.map((idx) => (
              <IndexWidget key={idx.info.ts_code} index={idx} />
            ))}
          </div>
        )}
      </div>

      {/* AI 问答 */}
      <div style={styles.chatWrap}>
        <ChatBox
          expanded={chatExpanded}
          onExpand={() => setChatExpanded(true)}
          onCollapse={() => setChatExpanded(false)}
        />
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { display: 'flex', flexDirection: 'column', gap: 12, height: '100%' },
  section: {
    background: '#fff', borderRadius: 14,
    padding: '14px 0 14px 14px',
    boxShadow: '0 2px 12px rgba(22,119,255,0.08)',
    border: '1px solid #e8f0fe',
  },
  sectionHeader: { paddingRight: 14, marginBottom: 10 },
  sectionTitle: {
    fontSize: 14, fontWeight: 700, color: '#0d1f3c',
    display: 'flex', alignItems: 'center', gap: 6,
  },
  indexScroll: { display: 'flex', gap: 10, overflowX: 'auto', paddingRight: 14, paddingBottom: 4, WebkitOverflowScrolling: 'touch' },
  chatWrap: { flex: 1, minHeight: 0 },
  loading: { color: '#8898aa', fontSize: 13, padding: '8px 14px' },
}
