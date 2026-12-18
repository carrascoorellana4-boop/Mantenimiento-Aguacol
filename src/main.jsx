import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import './tokens.css'
import './glass.css'
import './mobile.css'
import './select.css'

const MobileErpPreviewApp = lazy(() => import('./mobile/MobileErpPreviewApp.jsx'))

const isMobilePreviewRoute =
  typeof window !== 'undefined' &&
  /^\/preview\/mobile(\/|$)/.test(window.location.pathname)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isMobilePreviewRoute ? (
      <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Cargando prototipo móvil AGUACOL…</div>}>
        <MobileErpPreviewApp />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
