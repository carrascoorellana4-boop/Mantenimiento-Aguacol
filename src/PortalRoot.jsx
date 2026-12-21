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

  // Estado de cambio obligatorio de contraseña temporal en primer inicio de sesión
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [passChanging, setPassChanging] = useState(false)
  const [passError, setPassError] = useState('')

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

  // Cambio obligatorio de contraseña temporal en primer ingreso (web y móvil)
  const mustChangePassword = Boolean(session?.user?.user_metadata?.must_change_password)

  const handleForcePasswordChange = async (e) => {
    e.preventDefault()
    setPassError('')
    if (newPass.length < 8) {
      setPassError('La nueva contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (newPass !== confirmPass) {
      setPassError('Las contraseñas no coinciden.')
      return
    }
    setPassChanging(true)
    try {
      const { data, error } = await supabase.auth.updateUser({
        password: newPass,
        data: {
          ...(session.user.user_metadata || {}),
          must_change_password: false,
          password_changed_at: new Date().toISOString(),
        },
      })
      if (error) throw error
      setNewPass('')
      setConfirmPass('')
      if (data?.user) {
        setSession((prev) => (prev ? { ...prev, user: data.user } : prev))
      } else {
        const { data: refreshed } = await supabase.auth.getSession()
        if (refreshed?.session) setSession(refreshed.session)
      }
    } catch (err) {
      setPassError(err.message || 'No se pudo actualizar la contraseña. Inténtalo nuevamente.')
    } finally {
      setPassChanging(false)
    }
  }

  if (mustChangePassword) {
    const displayName = session.user.user_metadata?.nombre || session.user.user_metadata?.username || session.user.email
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem',
          background: 'linear-gradient(155deg, #061529 0%, #0a2540 55%, #071930 100%)',
          color: '#f8fafc',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '440px',
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid rgba(56, 189, 248, 0.28)',
            borderRadius: '18px',
            padding: '1.75rem',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div style={{ marginBottom: '1.1rem' }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                padding: '0.25rem 0.65rem',
                borderRadius: '999px',
                background: 'rgba(14, 165, 233, 0.16)',
                color: '#7dd3fc',
                marginBottom: '0.6rem',
              }}
            >
              Primer inicio de sesión · Seguridad AGUACOL
            </span>
            <h1 style={{ margin: '0 0 0.4rem', fontSize: '1.35rem', color: '#fff' }}>
              Actualiza tu contraseña temporal
            </h1>
            <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8', lineHeight: 1.5 }}>
              Hola <strong>{displayName}</strong>. Por seguridad, debes definir una contraseña personal antes de ingresar al ERP de Mantenimiento.
            </p>
          </div>

          {passError && (
            <div
              role="alert"
              style={{
                padding: '0.75rem 0.9rem',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#fca5a5',
                fontSize: '0.85rem',
                marginBottom: '1rem',
              }}
            >
              {passError}
            </div>
          )}

          <form onSubmit={handleForcePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
              <span>Nueva contraseña personal</span>
              <input
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
                required
                minLength={8}
                style={{
                  padding: '0.7rem 0.85rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontSize: '0.95rem',
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
              <span>Confirmar nueva contraseña</span>
              <input
                type="password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Repite tu nueva contraseña"
                autoComplete="new-password"
                required
                minLength={8}
                style={{
                  padding: '0.7rem 0.85rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontSize: '0.95rem',
                }}
              />
            </label>

            <button
              type="submit"
              disabled={passChanging}
              style={{
                marginTop: '0.4rem',
                padding: '0.8rem 1rem',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: passChanging ? 'wait' : 'pointer',
              }}
            >
              {passChanging ? 'Guardando contraseña...' : 'Guardar y acceder al ERP'}
            </button>

            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                fontSize: '0.82rem',
                cursor: 'pointer',
                padding: '0.35rem',
              }}
            >
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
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
