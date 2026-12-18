import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import PortalRoot from './PortalRoot.jsx'
import './tokens.css'
import './glass.css'
import './mobile.css'
import './select.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PortalRoot />
  </StrictMode>,
)
