import { useState, lazy, Suspense } from 'react'
import App from './App.jsx'
import PortalSelectorView from './components/PortalSelectorView.jsx'

const MobileErpPreviewApp = lazy(() => import('./mobile/MobileErpPreviewApp.jsx'))

function getInitialPortal() {
  if (typeof window === 'undefined') return 'web'
  const path = window.location.pathname || '/'
  const params = new URLSearchParams(window.location.search)

  // Respetar enlaces directos (QR público, notificaciones push de OT y ruta /preview/mobile)
  if (path.startsWith('/solicitud-mantenimiento') || params.has('ot')) {
    return 'web'
  }
  if (/^\/preview\/mobile(\/|$)/.test(path)) {
    return 'mobile'
  }
  const qPortal = (params.get('portal') || '').toLowerCase()
  if (qPortal === 'web' || qPortal === 'mobile') {
    return qPortal
  }

  // Al acceder normalmente a la interfaz, solicitar elegir Portal Web o Portal Móvil
  return null
}

export default function PortalRoot() {
  const [portal, setPortal] = useState(() => getInitialPortal())

  const handleSelectPortal = (nextPortal) => {
    setPortal(nextPortal)
    try {
      if (nextPortal === 'mobile' && window.location.pathname === '/') {
        window.history.replaceState({}, '', '/preview/mobile')
      } else if (nextPortal === 'web' && window.location.pathname.startsWith('/preview/mobile')) {
        window.history.replaceState({}, '', '/')
      } else if (nextPortal === null && window.location.pathname.startsWith('/preview/mobile')) {
        window.history.replaceState({}, '', '/')
      }
    } catch {
      // Ignorar si history API no está disponible
    }
  }

  if (portal === null) {
    return <PortalSelectorView onSelectPortal={handleSelectPortal} />
  }

  if (portal === 'mobile') {
    return (
      <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Cargando Portal Móvil AGUACOL…</div>}>
        <MobileErpPreviewApp
          onOpenPortalSelector={() => handleSelectPortal(null)}
          onSwitchToWeb={() => handleSelectPortal('web')}
        />
      </Suspense>
    )
  }

  return <App onOpenPortalSelector={() => handleSelectPortal(null)} />
}
