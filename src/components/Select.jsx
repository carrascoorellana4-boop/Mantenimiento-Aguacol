import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

// Selector propio de la app: reemplaza al <select> nativo con la misma interfaz (value, onChange, <option>, <optgroup>).
// onChange recibe un evento simulado { target: { value, id, name } }, igual de útil para los manejadores existentes.

const texto = (n) => (n == null || typeof n === 'boolean' ? '' : Array.isArray(n) ? n.map(texto).join('') : isValidElement(n) ? texto(n.props.children) : String(n))

// Aplana <option>, <optgroup> y fragmentos en una lista de ítems { value, label, disabled, group }.
function leerOpciones(children, group = null, out = []) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return
    if (c.type === Fragment) return leerOpciones(c.props.children, group, out)
    if (c.type === 'optgroup') return leerOpciones(c.props.children, c.props.label, out)
    if (c.type === 'option') {
      const label = texto(c.props.children)
      out.push({ value: String(c.props.value ?? label), label, disabled: Boolean(c.props.disabled), group })
    }
  })
  return out
}

const MOVIL = '(max-width: 768px)'

export default function Select({ value, onChange, className = '', id, disabled = false, children, style, placeholder, ...rest }) {
  const uid = useId()
  const listId = `${uid}-lista`
  const trigger = useRef(null)
  const panel = useRef(null)
  const buscador = useRef(null)
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const [consulta, setConsulta] = useState('')
  const [pos, setPos] = useState(null)
  const [movil, setMovil] = useState(false)

  const opciones = useMemo(() => leerOpciones(children), [children])
  const actual = String(value ?? '')
  const elegida = opciones.find((o) => o.value === actual)
  // La opción con valor vacío ("Todas", "Seleccione…") hace de texto de ayuda cuando no hay nada elegido
  const vacia = opciones.find((o) => o.value === '')
  const etiqueta = elegida && elegida.value !== '' ? elegida.label : (placeholder || vacia?.label || '')
  const conBuscador = opciones.length > 8
  const visibles = useMemo(() => {
    const q = consulta.trim().toLowerCase()
    return q ? opciones.filter((o) => o.label.toLowerCase().includes(q)) : opciones
  }, [opciones, consulta])
  const nombre = rest['aria-label'] || placeholder || vacia?.label || 'Seleccione una opción'

  const cerrar = (volver = true) => { setAbierto(false); setConsulta(''); if (volver) trigger.current?.focus() }
  const elegir = (o) => {
    if (!o || o.disabled) return
    cerrar()
    if (o.value !== actual) onChange?.({ target: { value: o.value, id, name: rest.name }, currentTarget: { value: o.value, id } })
  }

  const abrir = () => {
    if (disabled) return
    setMovil(window.matchMedia(MOVIL).matches)
    const i = visibles.findIndex((o) => o.value === actual)
    setActivo(i >= 0 ? i : 0)
    setAbierto(true)
  }

  // Posición bajo el campo (escritorio); si no cabe abajo, se abre hacia arriba
  useLayoutEffect(() => {
    if (!abierto || movil || !trigger.current) return
    const r = trigger.current.getBoundingClientRect()
    const alto = Math.min(320, window.innerHeight * 0.5)
    const abajo = window.innerHeight - r.bottom
    const arriba = abajo < alto && r.top > abajo
    const ancho = Math.min(Math.max(r.width, 240), window.innerWidth - 16)
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)), width: ancho, ...(arriba ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), maxHeight: Math.max(160, Math.min(alto, (arriba ? r.top : abajo) - 16)) })
  }, [abierto, movil, visibles.length])

  useEffect(() => {
    if (!abierto) return undefined
    const fuera = (e) => { if (!panel.current?.contains(e.target) && !trigger.current?.contains(e.target)) cerrar(false) }
    const mover = (e) => { if (!panel.current?.contains(e.target)) cerrar(false) }
    document.addEventListener('pointerdown', fuera)
    window.addEventListener('resize', mover)
    if (!movil) window.addEventListener('scroll', mover, true)
    if (conBuscador) setTimeout(() => buscador.current?.focus(), 0)
    else panel.current?.focus()
    return () => { document.removeEventListener('pointerdown', fuera); window.removeEventListener('resize', mover); window.removeEventListener('scroll', mover, true) }
  }, [abierto]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { panel.current?.querySelector('[data-activo="true"]')?.scrollIntoView({ block: 'nearest' }) }, [activo, abierto])

  const teclado = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); cerrar() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((a) => Math.min(a + 1, visibles.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Home') { e.preventDefault(); setActivo(0) }
    else if (e.key === 'End') { e.preventDefault(); setActivo(visibles.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); elegir(visibles[activo]) }
    else if (e.key === 'Tab') cerrar(false)
  }
  const tecladoCampo = (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir() }
  }

  let grupoPrevio = null
  return (
    <>
      <button
        ref={trigger} type="button" id={id} role="combobox" aria-haspopup="listbox" aria-expanded={abierto} aria-controls={abierto ? listId : undefined}
        aria-label={rest['aria-label']} data-testid={rest['data-testid']} disabled={disabled} style={style}
        className={`cs-trigger ${className} ${!elegida || elegida.value === '' ? 'cs-vacio' : ''}`}
        onClick={() => (abierto ? cerrar() : abrir())} onKeyDown={tecladoCampo}
      >
        <span className="cs-texto">{etiqueta}</span>
        <Icon n="down" size="1.1em" className="cs-flecha" />
      </button>
      {abierto && createPortal(
        <>
          {movil && <div className="cs-velo" onClick={() => cerrar()} aria-hidden="true" />}
          <div
            ref={panel} className={`cs-panel ${movil ? 'cs-hoja' : ''}`} style={movil ? undefined : pos || { visibility: 'hidden' }}
            role="presentation" tabIndex={-1} onKeyDown={teclado}
          >
            {movil && <div className="cs-titulo"><span>{nombre}</span><button type="button" className="cs-cerrar" aria-label="Cerrar" onClick={() => cerrar()}><Icon n="x" size="1.2em" /></button></div>}
            {conBuscador && (
              <div className="cs-buscar">
                <Icon n="search" size="1.1em" />
                <input ref={buscador} type="text" inputMode="search" value={consulta} placeholder="Buscar…" aria-label="Buscar en la lista"
                  onChange={(e) => { setConsulta(e.target.value); setActivo(0) }} />
              </div>
            )}
            <ul id={listId} role="listbox" className="cs-lista" aria-label={nombre}>
              {visibles.length === 0 && <li className="cs-nada" role="presentation">Sin resultados</li>}
              {visibles.map((o, i) => {
                const cab = o.group && o.group !== grupoPrevio ? <li key={`g-${o.group}-${i}`} className="cs-grupo" role="presentation">{o.group}</li> : null
                grupoPrevio = o.group
                return (
                  <Fragment key={`${o.value}-${i}`}>
                    {cab}
                    <li
                      role="option" aria-selected={o.value === actual} aria-disabled={o.disabled || undefined} data-activo={i === activo}
                      className={`cs-opcion ${o.value === actual ? 'cs-elegida' : ''} ${i === activo ? 'cs-activa' : ''} ${o.disabled ? 'cs-inhabilitada' : ''}`}
                      onPointerEnter={() => setActivo(i)} onClick={() => elegir(o)}
                    >
                      <span>{o.label || 'Sin valor'}</span>
                      {o.value === actual && <Icon n="check" size="1.1em" />}
                    </li>
                  </Fragment>
                )
              })}
            </ul>
          </div>
        </>,
        document.body,
      )}
    </>
  )
}
