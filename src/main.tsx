import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initTheme } from './contexts/ThemeContext.tsx'
import App from './App.tsx'

// Apply the saved theme before the first paint so there is no light flash.
initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
