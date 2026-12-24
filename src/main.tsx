import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { db } from './db/db'
import { ensureSeeded } from './db/seed'
import { startHealthSync } from './db/healthSync'
import { firstSettings } from './db/settings'
import { requestPersistentStorage } from './db/storage'
import { showTheme } from './showTheme'

showTheme(window.location.hash.slice(1), firstSettings().theme)
void ensureSeeded(db).then(startHealthSync)
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
)
