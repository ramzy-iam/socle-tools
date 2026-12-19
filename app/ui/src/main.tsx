import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { blockBrowserMenu } from './lib/context-menu'
import './styles.css'

const container = document.getElementById('root')

if (!container) {
  throw new Error('Root element #root is missing from index.html')
}

// Kept while developing, where Reload and Inspect help.
if (import.meta.env.PROD) {
  document.addEventListener('contextmenu', blockBrowserMenu)
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
