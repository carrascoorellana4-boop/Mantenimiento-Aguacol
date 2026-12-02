import { lazy, Suspense } from 'react'

// Carga una vista pesada solo al abrirla; el resto de la app no espera su código.
export default function lazyView(loader) {
  const View = lazy(loader)
  return function LazyView(props) {
    return (
      <Suspense fallback={<div className="state-card" role="status">Cargando…</div>}>
        <View {...props} />
      </Suspense>
    )
  }
}
