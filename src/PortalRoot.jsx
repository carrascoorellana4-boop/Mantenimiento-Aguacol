import { useState, useEffect } from 'react'
import App from './App.jsx'
import LoginView from './components/LoginView.jsx'
import PortalSelectorView from './components/PortalSelectorView.jsx'
import { supabase } from './lib/supabase.js'

function isPublicSolicitudPath() {
  if (typeof window === 'undefined') return false
  const p = (window.location.pathname || '').toLowerCase()
  const h = (window.location.hash || '').toLowerCase()
  return (
    p === '/solicitud-mantenimiento' ||
    p.startsWith('/solicitud-mantenimiento/') ||
    p.startsWith('/solicitud') ||
    h.includes('solicitud-mantenimiento')
  )
}

function getInitialPortal() {
  if (typeof window === 'undefined') return 'web'
  const path = window.location.pathname || '/'
  const params = new URLSearchParams(window.location.search)

  // Respetar enlaces directos (QR público, notificaciones push de OT y ruta /movil)
  if (isPublicSolicitudPath() || params.has('ot')) {
    return 'web'
  }
  if (/^\/(movil|preview\/mobile)(\/|$)/.test(path)) {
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
  const [session, setSession] = useState(null)
  const [authChecking, setAuthChecking] = useState(true)

  // Estado compartido de LoginView (idéntico para Portal Web y Portal Móvil)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState('')

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data: { session: s } }) => {
        setSession(s)
        setAuthChecking(false)
      })
      .catch(() => {
        setAuthChecking(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthChecking(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    try {
      if (portal === 'mobile' && /^\/preview\/mobile(\/|$)/.test(window.location.pathname || '')) {
        window.history.replaceState({}, '', '/movil')
      }
    } catch {
      // Ignorar si history API no está disponible
    }
  }, [portal])

  const handleSelectPortal = (nextPortal) => {
    setLoginError('')
    setPortal(nextPortal)
    try {
      const currPath = window.location.pathname || '/'
      if (nextPortal === 'mobile' && (currPath === '/' || currPath.startsWith('/preview/mobile'))) {
        window.history.replaceState({}, '', '/movil')
      } else if (
        (nextPortal === 'web' || nextPortal === null) &&
        (currPath.startsWith('/movil') || currPath.startsWith('/preview/mobile'))
      ) {
        window.history.replaceState({}, '', '/')
      }
    } catch {
      // Ignorar si history API no está disponible
    }
  }

  const handleLoginSubmit = async (e) => {
    e.preventDefault()
    setLoginError('')

    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Ingresa tu usuario y tu contraseña.')
      return
    }

    let usuario = loginEmail.trim().toLowerCase()
    if (usuario === 'lizette' || usuario === 'lizettedonoso' || usuario === 'lizette.donoso') {
      usuario = 'ldonoso'
    }
    const correo = usuario.includes('@') ? usuario : `${usuario}@aguacol.cl`

    setLoginLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: correo,
        password: loginPassword,
      })

      if (error) {
        setLoginError(
          error.status === 429
            ? 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
            : error.status >= 500 || /fetch|network/i.test(error.message)
              ? 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos segundos.'
              : 'Usuario o contraseña incorrectos.'
        )
      } else {
        setLoginEmail('')
        setLoginPassword('')
      }
    } catch {
      setLoginError('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setLoginLoading(false)
    }
  }

  // Ruta pública QR de solicitudes: acceso directo sin login
  if (isPublicSolicitudPath()) {
    return <App portalMode="web" onOpenPortalSelector={() => handleSelectPortal(null)} />
  }

  // Pantalla selectora inicial (Portal Web / Portal Móvil)
  if (portal === null) {
    return <PortalSelectorView onSelectPortal={handleSelectPortal} />
  }

  // Verificando sesión persistente antes de mostrar login o portal
  if (authChecking) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#091e3a', color: '#38bdf8' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="login-spinner" style={{ width: '36px', height: '36px', margin: '0 auto 1rem auto' }} />
          <p style={{ fontSize: '0.9rem', fontWeight: 500 }}>Verificando sesión...</p>
        </div>
      </div>
    )
  }

  // Autenticación unificada: idéntica para Portal Web y Portal Móvil
  if (!session) {
    return (
      <LoginView
        email={loginEmail}
        setEmail={setLoginEmail}
        password={loginPassword}
        setPassword={setLoginPassword}
        loading={loginLoading}
        error={loginError}
        onSubmit={handleLoginSubmit}
        onBack={() => handleSelectPortal(null)}
        backLabel="Volver a seleccionar portal"
      />
    )
  }

  // Portal Web y Portal Móvil comparten exactamente la misma información, dashboards y permisos reales
  return (
    <App
      portalMode={portal === 'mobile' ? 'mobile' : 'web'}
      initialSession={session}
      onOpenPortalSelector={() => handleSelectPortal(null)}
    />
  )
}
