import { useState, useMemo } from 'react'
import Icon from './Icon'
import DisponibilidadKpiView from './DisponibilidadKpiView'
import DisponibilidadJjvView from './DisponibilidadJjvView'
import { getUserAllowedArea, isAreaMatching } from '../lib/authRoles'
import './DisponibilidadKpi.css'
import './DisponibilidadJjv.css'

/**
 * Pantalla selectora de área para el módulo KPI de Disponibilidad.
 *
 * Flujo oficial:
 * Inicio / Menú lateral -> KPI de Disponibilidad -> Selector de área:
 *   - Opción A: KPI de Mantenimiento de Plásticos (dashboard histórico intacto)
 *   - Opción B: KPI de Producción JJV (10 líneas JJV + Cloro)
 */
export default function DisponibilidadHubView({
  session = null,
  _session = null,
  isAdmin = false,
  equiposList = [],
  onBack,
}) {
  const currentSession = session || _session
  const [selectedArea, setSelectedArea] = useState(null) // null | 'plasticos' | 'jjv'

  const userAllowedArea = useMemo(() => {
    return getUserAllowedArea(currentSession?.user)
  }, [currentSession?.user])

  // Respeto estricto de permisos de área sin ampliar roles restringidos
  const canAccessPlasticos = useMemo(() => {
    if (isAdmin || !userAllowedArea) return true
    return isAreaMatching(userAllowedArea, 'Plásticos')
  }, [isAdmin, userAllowedArea])

  const canAccessJjv = useMemo(() => {
    if (isAdmin || !userAllowedArea) return true
    return isAreaMatching(userAllowedArea, 'Producción JJV')
  }, [isAdmin, userAllowedArea])

  if (selectedArea === 'plasticos' && canAccessPlasticos) {
    return (
      <DisponibilidadKpiView
        session={currentSession}
        isAdmin={isAdmin}
        equiposList={equiposList}
        onBack={onBack}
        onBackToSelector={() => setSelectedArea(null)}
      />
    )
  }

  if (selectedArea === 'jjv' && canAccessJjv) {
    return (
      <DisponibilidadJjvView
        session={currentSession}
        isAdmin={isAdmin}
        equiposList={equiposList}
        onBack={onBack}
        onBackToSelector={() => setSelectedArea(null)}
      />
    )
  }

  return (
    <div className="kpi-hub-container">
      <header className="kpi-hub-header">
        <div className="kpi-hub-header-top">
          {onBack && (
            <button type="button" className="disp-btn-secondary" onClick={onBack}>
              <Icon n="left" size="1.05em" /> Inicio
            </button>
          )}
          <h1 className="disp-title">KPI de Disponibilidad</h1>
        </div>
        <p className="disp-subtitle">
          Seleccione el área productiva para consultar sus indicadores de disponibilidad, planificación operacional y detenciones validadas de forma independiente.
        </p>
      </header>

      <div className="kpi-hub-grid" role="list">
        {/* Opción A: KPI de Mantenimiento de Plásticos */}
        <button
          type="button"
          className="kpi-hub-card kpi-hub-card-plasticos"
          onClick={() => canAccessPlasticos && setSelectedArea('plasticos')}
          disabled={!canAccessPlasticos}
          role="listitem"
        >
          <div>
            <div className="kpi-hub-card-top">
              <span className="kpi-hub-icon kpi-hub-icon-plasticos">
                <Icon n="factory" size="1.35em" />
              </span>
              <span className="kpi-hub-badge kpi-hub-badge-plasticos">11 máquinas productivas</span>
            </div>

            <h2 className="kpi-hub-card-title">KPI de Mantenimiento de Plásticos</h2>
            <p className="kpi-hub-card-desc">
              Dashboard consolidado de disponibilidad de Plásticos con registros históricos validados, planificación de producción y auditoría de detenciones.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="kpi-hub-tags">
              <span className="kpi-hub-tag">Extrusión M1–M5</span>
              <span className="kpi-hub-tag">Sopladoras S1–S2</span>
              <span className="kpi-hub-tag">Inyección I1–I4</span>
            </div>

            {!canAccessPlasticos ? (
              <div className="kpi-hub-lock-note">
                <Icon n="shield" size="1em" /> Acceso restringido por permisos de área ({userAllowedArea})
              </div>
            ) : (
              <div className="kpi-hub-cta">
                <span>Ingresar a Mantenimiento de Plásticos</span>
                <Icon n="right" size="1.15em" />
              </div>
            )}
          </div>
        </button>

        {/* Opción B: KPI de Producción JJV */}
        <button
          type="button"
          className="kpi-hub-card kpi-hub-card-jjv"
          onClick={() => canAccessJjv && setSelectedArea('jjv')}
          disabled={!canAccessJjv}
          role="listitem"
        >
          <div>
            <div className="kpi-hub-card-top">
              <span className="kpi-hub-icon kpi-hub-icon-jjv">
                <Icon n="flask" size="1.35em" />
              </span>
              <span className="kpi-hub-badge kpi-hub-badge-jjv">11 unidades productivas</span>
            </div>

            <h2 className="kpi-hub-card-title">KPI de Producción JJV</h2>
            <p className="kpi-hub-card-desc">
              Disponibilidad operacional independiente para las diez líneas de producción JJV y la unidad productiva de Cloro, con planificación propia y validación de OTs.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="kpi-hub-tags">
              <span className="kpi-hub-tag">JJV Líneas 1–10</span>
              <span className="kpi-hub-tag">Cloro (Galpón de Cloro)</span>
              <span className="kpi-hub-tag">Planificación independiente</span>
            </div>

            {!canAccessJjv ? (
              <div className="kpi-hub-lock-note">
                <Icon n="shield" size="1em" /> Acceso restringido por permisos de área ({userAllowedArea})
              </div>
            ) : (
              <div className="kpi-hub-cta">
                <span>Ingresar a Producción JJV</span>
                <Icon n="right" size="1.15em" />
              </div>
            )}
          </div>
        </button>
      </div>
    </div>
  )
}
