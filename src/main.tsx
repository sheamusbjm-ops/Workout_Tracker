import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { db } from './db/db'
import { ensureSeeded } from './db/seed'
import { startHealthSync } from './db/healthSync'
import { requestPersistentStorage } from './db/storage'

void ensureSeeded(db).then(startHealthSync)
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
