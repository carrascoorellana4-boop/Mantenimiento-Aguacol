import Icon from './Icon'

// Avisos de error y de éxito de una pantalla, con botón para cerrarlos.
export default function Avisos({ error, exito, onCerrarError, onCerrarExito }) {
  return (
    <>
      {error && (
        <div className="notice-banner notice-banner-error" role="alert">
          <Icon n="warn" />
          <span>{error}</span>
          <button type="button" className="notice-banner-close" onClick={onCerrarError}>
            <Icon n="x" />
          </button>
        </div>
      )}
      {exito && (
        <div className="notice-banner notice-banner-success" role="status">
          <Icon n="check" />
          <span>{exito}</span>
          <button type="button" className="notice-banner-close" onClick={onCerrarExito}>
            <Icon n="x" />
          </button>
        </div>
      )}
    </>
  )
}
