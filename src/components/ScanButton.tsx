import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { Button } from './ui'

// The camera reader is about 1 MB, so it loads the first time someone scans.
const Scanner = lazy(() => import('./BarcodeScanner').then((m) => ({ default: m.BarcodeScanner })))

class LoadGuard extends Component<{ onClose: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alertdialog" aria-label="Scanner didn’t load" className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black px-6 text-center">
        <p>The scanner didn’t load. Close and reopen SHEA while online, or type the number under the barcode.</p>
        <Button onClick={this.props.onClose}>Close</Button>
      </div>
    )
  }
}

export function ScanButton({ onFound, children, variant, className }: {
  onFound: (code: string) => void; children: ReactNode; variant?: 'primary' | 'secondary'; className?: string
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>
        <span className="flex items-center justify-center gap-2">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.5 9v6M16 9v6" /></svg>
          {children}
        </span>
      </Button>
      {open && (
        <LoadGuard onClose={close}>
          <Suspense fallback={<div className="fixed inset-0 z-30 flex items-center justify-center bg-black text-zinc-300">Starting the camera…</div>}>
            <Scanner onClose={close} onFound={(code) => { close(); onFound(code) }} />
          </Suspense>
        </LoadGuard>
      )}
    </>
  )
}
