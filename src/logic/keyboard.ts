/** Smaller gaps are the browser's own bars sliding, not a keyboard. */
const MIN_KEYBOARD = 100

/**
 * How far to lift something fixed to the bottom of the screen so an open keyboard doesn't cover it.
 * All in CSS pixels from the top of the page's viewport. `bottom` is where the thing ends when it isn't lifted.
 */
export function keyboardLift(bottom: number, visible: { offsetTop: number; height: number; scale: number }): number {
  if (visible.scale > 1.01) return 0 // zoomed in by hand
  const hidden = Math.round(bottom - (visible.offsetTop + visible.height))
  return hidden >= MIN_KEYBOARD ? hidden : 0
}
