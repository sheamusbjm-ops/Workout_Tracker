import { useEffect, type RefObject } from 'react'
import { keyboardLift } from '../logic/keyboard'

/**
 * Keeps a bar at the bottom of the screen above the phone's keyboard while one of its own fields is being typed in.
 * iPhones lay the keyboard over the page without telling it, so the visible area is measured instead.
 */
export function useKeyboardLift(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const visible = window.visualViewport
    if (!visible) return
    let lift = 0
    const place = () => {
      const bar = ref.current
      if (!bar) return
      const field = document.activeElement
      const elsewhere = field instanceof HTMLElement && field.matches('input, textarea, select') && !bar.contains(field)
      const next = elsewhere ? 0 : keyboardLift(bar.getBoundingClientRect().bottom + lift, visible)
      if (next === lift) return
      lift = next
      bar.style.transform = lift ? `translateY(${-lift}px)` : ''
    }
    // Not on blur: the bar would drop away from under the finger that is pressing one of its buttons.
    visible.addEventListener('resize', place)
    visible.addEventListener('scroll', place)
    document.addEventListener('focusin', place)
    return () => {
      visible.removeEventListener('resize', place)
      visible.removeEventListener('scroll', place)
      document.removeEventListener('focusin', place)
    }
  }, [ref])
}
