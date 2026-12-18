import { useEffect, useRef } from 'react'
import Icon from '../components/Icon'

/**
 * Diálogo de confirmación nativo (<dialog>) para acciones críticas en móvil.
 */
export function MobileConfirmDialog({
  open,
  title = 'Confirmar acción',
  message = '',
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (open && !el.open) {
      el.showModal()
    } else if (!open && el.open) {
      el.close()
    }
  }, [open])

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      className="mob-dialog"
      aria-labelledby="mob-confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        onCancel?.()
      }}
    >
      <div className="mob-dialog-body">
        <h3 id="mob-confirm-title" className="mob-dialog-title">{title}</h3>
        <p className="mob-dialog-msg">{message}</p>
        <div className="mob-dialog-actions">
          <button type="button" className="mob-btn mob-btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`mob-btn ${danger ? 'mob-btn-danger' : 'mob-btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/**
 * Hoja inferior táctil (Bottom Sheet) para fichas de detalle y formularios verticales.
 */
export function MobileBottomSheet({ open, title, subtitle = '', onClose, children }) {
  if (!open) return null

  return (
    <div
      className="mob-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="mob-sheet">
        <div className="mob-sheet-handle" aria-hidden="true" />
        <header className="mob-sheet-header">
          <div style={{ minWidth: 0 }}>
            <h2 className="mob-sheet-title">{title}</h2>
            {subtitle && <p className="mob-sheet-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="mob-icon-btn"
            aria-label="Cerrar panel"
            onClick={onClose}
          >
            <Icon n="x" size="1.15em" />
          </button>
        </header>
        <div className="mob-sheet-content">{children}</div>
      </div>
    </div>
  )
}

/**
 * Breadcrumb compacto accesible para orientación jerárquica en móvil.
 */
export function MobileBreadcrumb({ trail = [], onNavigate }) {
  if (!trail || trail.length < 2) return null

  return (
    <nav className="mob-breadcrumb" aria-label="Ruta actual">
      <ol>
        {trail.map((item, idx) => {
          const isCurrent = idx === trail.length - 1
          return (
            <li key={`${item.route}-${idx}`}>
              <a
                href={`#preview-${item.route}`}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  if (!isCurrent) onNavigate(item.route)
                }}
              >
                {item.label}
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * Badge unificado de estado / prioridad / disponibilidad.
 */
export function MobileBadge({ variant = 'neutral', children }) {
  return <span className={`mob-badge mob-badge-${variant}`}>{children}</span>
}

/**
 * Aviso temporal de confirmación (toast).
 */
export function MobileToast({ message, onDismiss }) {
  if (!message) return null
  return (
    <div className="mob-toast" role="status" aria-live="polite">
      <Icon n="check" size="1em" />
      <span>{message}</span>
      <button type="button" className="mob-toast-close" aria-label="Cerrar aviso" onClick={onDismiss}>
        <Icon n="x" size="0.9em" />
      </button>
    </div>
  )
}
