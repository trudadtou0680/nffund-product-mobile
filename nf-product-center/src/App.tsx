import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import HomePage from './pages/HomePage'
import ProductListPage from './pages/ProductListPage'
import ProductDetailPage from './pages/ProductDetailPage'
import PeerPage from './pages/PeerPage'
import PeerPoolPage from './pages/PeerPoolPage'
import PeerPKPage from './pages/PeerPKPage'

// iPhone X: 375×812, safe area bottom ~34px
const NAVBAR_H = 56
const STATUS_H = 52 // status bar placeholder

function BottomNav() {
  const location = useLocation()
  const navigate = useNavigate()

  const tabs = [
    { path: '/', label: '首页', icon: '⊙' },
    { path: '/products', label: '产品', icon: '◫' },
    { path: '/peer', label: '同业', icon: '◈' },
  ]

  const active = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)

  return (
    <nav style={styles.nav}>
      {tabs.map((t) => (
        <button key={t.path} onClick={() => navigate(t.path)} style={styles.tab}>
          <span style={{ ...styles.icon, color: active(t.path) ? '#1677ff' : '#b0bec5' }}>{t.icon}</span>
          <span style={{ ...styles.tabLabel, color: active(t.path) ? '#1677ff' : '#b0bec5', fontWeight: active(t.path) ? 700 : 400 }}>
            {t.label}
          </span>
          {active(t.path) && <span style={styles.activeBar} />}
        </button>
      ))}
    </nav>
  )
}

function Layout() {
  return (
    <div style={styles.shell}>
      <div style={styles.statusBar}>
        <div style={styles.brandRow}>
          <span style={styles.brandDot} />
          <span style={styles.brand}>产品生命周期</span>
          <span style={styles.brandDotGold} />
        </div>
      </div>
      <main style={styles.main}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductListPage />} />
          <Route path="/products/:code" element={<ProductDetailPage />} />
          <Route path="/peer" element={<PeerPage />} />
          <Route path="/peer/:poolId" element={<PeerPoolPage />} />
          <Route path="/peer/:poolId/pk" element={<PeerPKPage />} />
          <Route path="/pk" element={<PeerPKPage />} />
        </Routes>
      </main>
      <BottomNav />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Layout />
    </BrowserRouter>
  )
}

const styles: Record<string, React.CSSProperties> = {
  shell: {
    display: 'flex', flexDirection: 'column',
    height: '100dvh', width: '100%',
    background: '#f0f6ff', overflow: 'hidden',
  },
  statusBar: {
    height: STATUS_H,
    background: 'linear-gradient(135deg, #1677ff 0%, #0ea5e9 100%)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
    boxShadow: '0 2px 12px rgba(22,119,255,0.25)',
  },
  brandRow: {
    display: 'flex', alignItems: 'center', gap: 8,
  },
  brandDot: {
    width: 6, height: 6, borderRadius: '50%',
    background: 'rgba(255,255,255,0.5)',
    display: 'inline-block',
  },
  brandDotGold: {
    width: 6, height: 6, borderRadius: '50%',
    background: '#e8a020',
    display: 'inline-block',
  },
  brand: { fontSize: 16, fontWeight: 700, color: '#fff', letterSpacing: 2 },
  main: {
    flex: 1, overflowY: 'auto', overflowX: 'hidden',
    padding: '12px 16px',
    paddingBottom: 8,
  },
  nav: {
    height: NAVBAR_H, background: '#fff',
    borderTop: '1px solid #e8f0fe',
    display: 'flex', flexShrink: 0,
    paddingBottom: 'env(safe-area-inset-bottom)',
    boxShadow: '0 -2px 12px rgba(22,119,255,0.06)',
  },
  tab: {
    flex: 1, display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: 2,
    background: 'none', border: 'none', cursor: 'pointer',
    position: 'relative',
  },
  activeBar: {
    position: 'absolute', bottom: 0, left: '50%',
    transform: 'translateX(-50%)',
    width: 24, height: 2.5,
    background: '#e8a020',
    borderRadius: 2,
  },
  icon: { fontSize: 20, lineHeight: 1 },
  tabLabel: { fontSize: 11 },
}
