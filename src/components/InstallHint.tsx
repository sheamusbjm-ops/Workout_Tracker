import { useState } from 'react'

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

/** Nudge to install: Safari can evict data of sites that aren't on the Home Screen. */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => isStandalone() || localStorage.getItem('install-hint-dismissed') === '1')
  if (hidden) return null
  return (
    <div className="mt-3 rounded-2xl bg-raised p-4 text-sm text-dim">
      <p className="text-base text-soft">Install the app</p>
      <p className="mt-1">
        Tap Share, then <strong>Add to Home Screen</strong>. It then opens full-screen, works offline, and your phone is far less likely to clear your data.
      </p>
      <button type="button" className="-mb-2 min-h-11 text-soft underline underline-offset-4" onClick={() => { localStorage.setItem('install-hint-dismissed', '1'); setHidden(true) }}>
        Dismiss
      </button>
    </div>
  )
}
