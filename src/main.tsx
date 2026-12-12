import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'
import { startRobotel } from './lib/robotelInit'

registerSW({ immediate: true })
startRobotel() // robotul comun (shared/robotel.v2.js); fără el aplicația merge, doar fără asistent

// Ask the browser not to evict our IndexedDB data (first run; harmless if already granted/unsupported).
void navigator.storage?.persist?.().catch(() => undefined)

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
