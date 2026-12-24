import { useEffect } from 'react'
import { commitTyping } from './commitTyping'

/** A phone can close an app that is in the background without telling it. So what is being typed is stored on the way out. */
export function useKeepTyping() {
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') commitTyping() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', commitTyping, true)
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', commitTyping, true) }
  }, [])
}
