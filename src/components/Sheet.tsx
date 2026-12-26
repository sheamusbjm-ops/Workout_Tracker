import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { useKeyboardLift } from './useKeyboardLift'

/**
 * A panel over the page. The browser keeps the Tab key inside it, closes it on Escape and puts the focus back after.
 * `id` says what is in it: when that changes, the panel starts from the top again. Close it with ref.current.close().
 * `tall` fills the screen from the top, for lists that are typed into, so the phone's keyboard covers only the end.
 */
export function Sheet({ ref, id, title, tall = false, onClose, children }: {
  ref: RefObject<HTMLDialogElement | null>; id: string; title: string; tall?: boolean; onClose: () => void; children: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useKeyboardLift(ref)
  // Before the next paint, so that an iPhone still counts it as part of the tap and shows the keyboard for a search field.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    const field = dialog.querySelector<HTMLElement>('input[type="search"]')
    ;(field ?? heading.current)?.focus()
  }, [ref, id])
  return (
    <dialog ref={ref} aria-labelledby="sheet-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
      className={`mx-auto w-full max-w-xl overflow-y-auto overscroll-contain border-line bg-raised p-0 text-soft backdrop:bg-black/70 ${tall ? 'my-0 h-dvh max-h-none pt-safe' : 'mt-auto mb-0 max-h-[90dvh] rounded-t-3xl border-t'}`}>
      <div className="px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <h2 ref={heading} id="sheet-title" tabIndex={-1} className="text-xl font-semibold outline-none">{title}</h2>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-control active:bg-line">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M6 18 18 6" /></svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
