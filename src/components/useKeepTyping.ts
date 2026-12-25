import { useEffect } from 'react'
import { commitTyping } from './commitTyping'

/**
 * A phone can close an app that is in the background without telling it, and a page that is left is gone for good.
 * So what is being typed is stored on the way out. Not on 'pagehide': by then it is too late to store anything.
 */
export function useKeepTyping() {
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') commitTyping() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', commitTyping)
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('beforeunload', commitTyping) }
  }, [])
}
