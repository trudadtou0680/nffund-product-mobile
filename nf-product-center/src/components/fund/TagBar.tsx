import { useState } from 'react'

interface Props {
  activeTags: string[]
  tagLogic: 'AND' | 'OR'
  onChange: (tags: string[], logic: 'AND' | 'OR') => void
}

const TAG_GROUPS = [
  { label: '产品类型', tags: ['股票型', '混合型', '债券型', '货币型', '指数型'] },
  { label: '风险等级', tags: ['高风险', '中风险', '低风险'] },
  { label: '费率', tags: ['高费率', '低费率'] },
  { label: '产品形式', tags: ['ETF', 'LOF'] },
]

const ALL_TAGS = TAG_GROUPS.flatMap((g) => g.tags)

export default function TagBar({ activeTags, tagLogic, onChange }: Props) {
  const [expanded, setExpanded] = useState(false)
  const hasActive = activeTags.length > 0

  const toggle = (tag: string) => {
    const next = activeTags.includes(tag)
      ? activeTags.filter((t) => t !== tag)
      : [...activeTags, tag]
    onChange(next, tagLogic)
  }

  const setLogic = (logic: 'AND' | 'OR') => onChange(activeTags, logic)

  return (
    <div style={styles.wrap}>
      {/* 收起态：标签横向滚动 + 展开按钮 */}
      {!expanded && (
        <div style={styles.collapsedRow}>
          <div style={styles.scrollArea}>
            {ALL_TAGS.map((tag) => {
              const active = activeTags.includes(tag)
              return (
                <button
                  key={tag}
                  onClick={() => toggle(tag)}
                  style={{ ...styles.tag, ...(active ? styles.tagActive : styles.tagInactive) }}
                >
                  {tag}
                </button>
              )
            })}
          </div>
          <button style={styles.expandBtn} onClick={() => setExpanded(true)}>
            {hasActive ? `已选${activeTags.length}` : '更多'} ▼
          </button>
        </div>
      )}

      {/* 展开态：分组展示 */}
      {expanded && (
        <>
          <div style={styles.expandedHeader}>
            <span style={styles.title}>
              标签筛选
              {hasActive && <span style={styles.badge}>{activeTags.length}</span>}
            </span>
            <div style={styles.headerRight}>
              {hasActive && (
                <>
                  <button
                    style={{ ...styles.logicBtn, ...(tagLogic === 'AND' ? styles.logicActive : {}) }}
                    onClick={() => setLogic('AND')}
                  >全部满足</button>
                  <button
                    style={{ ...styles.logicBtn, ...(tagLogic === 'OR' ? styles.logicActive : {}) }}
                    onClick={() => setLogic('OR')}
                  >任一满足</button>
                </>
              )}
              <button style={styles.expandBtn} onClick={() => setExpanded(false)}>收起 ▲</button>
            </div>
          </div>
          <div style={styles.groupList}>
            {TAG_GROUPS.map((group) => (
              <div key={group.label} style={styles.group}>
                <span style={styles.groupLabel}>{group.label}</span>
                <div style={styles.tagRow}>
                  {group.tags.map((tag) => {
                    const active = activeTags.includes(tag)
                    return (
                      <button
                        key={tag}
                        onClick={() => toggle(tag)}
                        style={{ ...styles.tag, ...(active ? styles.tagActive : styles.tagInactive) }}
                      >
                        {tag}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            {hasActive && (
              <button style={styles.clearBtn} onClick={() => onChange([], tagLogic)}>清除全部</button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export { ALL_TAGS }

const styles: Record<string, React.CSSProperties> = {
  wrap: { background: '#fff', borderRadius: 12, padding: '8px 12px', boxShadow: '0 2px 10px rgba(22,119,255,0.08)', border: '1px solid #e8f0fe' },
  // 收起态
  collapsedRow: { display: 'flex', alignItems: 'center', gap: 8 },
  scrollArea: {
    display: 'flex', gap: 6, overflowX: 'auto', flex: 1,
    WebkitOverflowScrolling: 'touch',
    msOverflowStyle: 'none',
    scrollbarWidth: 'none',
  } as React.CSSProperties,
  // 展开态
  expandedHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 13, fontWeight: 700, color: '#0d1f3c', display: 'flex', alignItems: 'center', gap: 4 },
  badge: { background: '#1677ff', color: '#fff', borderRadius: 10, fontSize: 11, padding: '1px 6px' },
  headerRight: { display: 'flex', alignItems: 'center', gap: 6 },
  logicBtn: { padding: '3px 8px', borderRadius: 12, border: '1px solid #c8dbff', background: '#f0f6ff', color: '#1677ff', fontSize: 11, cursor: 'pointer' },
  logicActive: { background: '#1677ff', color: '#fff', borderColor: '#1677ff' },
  groupList: { display: 'flex', flexDirection: 'column', gap: 10 },
  group: { display: 'flex', flexDirection: 'column', gap: 6 },
  groupLabel: { fontSize: 11, color: '#8898aa', fontWeight: 600 },
  tagRow: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  clearBtn: { alignSelf: 'flex-start', background: 'none', border: '1px solid #ddd', borderRadius: 8, padding: '4px 10px', fontSize: 12, color: '#8898aa', cursor: 'pointer' },
  // 共用
  expandBtn: { background: 'none', border: 'none', color: '#1677ff', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, padding: '2px 0', fontWeight: 600 },
  tag: { border: 'none', borderRadius: 20, padding: '4px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 },
  tagActive: { background: '#fff8ed', color: '#e8a020', border: '1px solid #e8a020' } as React.CSSProperties,
  tagInactive: { background: '#f0f6ff', color: '#1677ff', border: '1px solid transparent' } as React.CSSProperties,
}
