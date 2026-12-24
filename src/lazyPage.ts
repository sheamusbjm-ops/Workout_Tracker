import { lazy, type ComponentType } from 'react'

const KEY = 'reloadedForMissingFile'

/** Reload to get the current version, unless that was just tried. */
function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { return false } // without storage it could reload forever
  window.location.reload()
  return true
}

/** A page whose code loads when it is first opened. If a new release replaced that file, the app reloads itself on the same page. */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>) {
  return lazy(() => load().then((page) => ({ default: page }), (error: unknown) => {
    if (reloadOnce()) return new Promise<never>(() => {}) // stay quiet until the reload happens
    throw error
  }))
}
