import { useState } from 'react'

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

/** Nudge to install: Safari can evict data of sites that aren't on the Home Screen. */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => isStandalone() || localStorage.getItem('install-hint-dismissed') === '1')
  if (hidden) return null
  return (
    <div className="mb-4 rounded-xl bg-slate-800 p-4 text-sm text-slate-300">
      <p className="font-semibold text-slate-100">Install the app</p>
      <p className="mt-1">
        Tap Share, then <strong>Add to Home Screen</strong>. It then opens full-screen, works offline, and your phone is far less likely to clear your data.
      </p>
      <button type="button" className="mt-2 text-green-400" onClick={() => { localStorage.setItem('install-hint-dismissed', '1'); setHidden(true) }}>
        Dismiss
      </button>
    </div>
  )
}
