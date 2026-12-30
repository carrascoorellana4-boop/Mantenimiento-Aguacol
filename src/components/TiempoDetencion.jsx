import Icon from './Icon'

// Horas y minutos que estuvo detenida la línea (ficha de la OT y diálogo de finalizar).
export default function TiempoDetencion({ horas, minutos, onHoras, onMinutos, formatMinutos }) {
  const total = (Number(horas) || 0) * 60 + (Number(minutos) || 0)
  return (
    <div className="ot-tiempo-detencion-box">
      <div className="ot-tiempo-detencion-header">
        <span className="ot-tiempo-detencion-icon"><Icon n="timer" size="1em" /></span>
        <div>
          <label className="form-label" style={{ marginBottom: 0 }}>
            Tiempo que estuvo detenida la línea <span className="required-mark">*</span>
          </label>
          <span className="ot-tiempo-detencion-sub">
            Indique las horas y minutos reales que la línea estuvo parada
          </span>
        </div>
      </div>
      <div className="ot-tiempo-inputs-row">
        <div className="ot-tiempo-input-group">
          <input type="number" min="0" max="999" className="form-input ot-tiempo-input" placeholder="0"
            value={horas} onChange={(e) => onHoras(e.target.value)} />
          <span className="ot-tiempo-unit">hrs</span>
        </div>
        <div className="ot-tiempo-input-group">
          <input type="number" min="0" max="59" className="form-input ot-tiempo-input" placeholder="0"
            value={minutos} onChange={(e) => onMinutos(e.target.value)} />
          <span className="ot-tiempo-unit">min</span>
        </div>
        {(Number(horas) > 0 || Number(minutos) > 0) && (
          <span className="ot-tiempo-total-badge">Total: {formatMinutos(total)} perdidos</span>
        )}
      </div>
    </div>
  )
}
