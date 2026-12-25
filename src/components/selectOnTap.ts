import type { FocusEvent, MouseEvent } from 'react'

/**
 * Tapping a number selects all of it, so typing replaces it. Safari's engine drops the selection again when the tap
 * ends, and new digits would land inside the old number (130 became 111130). So select once more when the tap is over.
 */
const TAP_MS = 1000
let focused: { field: HTMLInputElement; at: number } | null = null

export const selectOnTap = {
  onFocus(e: FocusEvent<HTMLInputElement>) {
    focused = { field: e.currentTarget, at: Date.now() }
    e.currentTarget.select()
  },
  onClick(e: MouseEvent<HTMLInputElement>) {
    const field = e.currentTarget
    // Later taps are there to put the cursor somewhere.
    const first = focused?.field === field && Date.now() - focused.at < TAP_MS
    focused = null
    const before = field.value
    // The selection goes only after this event, so wait for that. Leave anything typed in the meantime alone.
    if (first) setTimeout(() => { if (document.activeElement === field && field.value === before) field.select() })
  },
}
