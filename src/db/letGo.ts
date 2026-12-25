import type { WorkoutDB } from './db'

/**
 * Safari keeps a page you leave frozen in memory. If it was in the middle of reading or writing, its lock on the storage
 * stays, and the next copy of the app waits for it forever. So a page being put away stops what is unfinished, and starts
 * fresh if it is brought back. A frozen write would never finish, and a stopped one is undone as a whole.
 */
export function letGoWhenLeaving(db: WorkoutDB) {
  if (typeof window === 'undefined') return
  const open = new Set<IDBTransaction>()
  let away = false
  const stop = (tx: IDBTransaction) => { try { tx.abort() } catch { /* it had just finished */ } }
  db.use({
    stack: 'dbcore', name: 'letGoWhenLeaving',
    create: (core) => ({
      ...core,
      transaction(tables, mode, options) {
        const tx = core.transaction(tables, mode, options) as IDBTransaction
        open.add(tx)
        for (const over of ['complete', 'abort']) tx.addEventListener(over, () => open.delete(tx))
        if (away) stop(tx)
        return tx
      },
    }),
  })
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) return
    away = true
    for (const tx of [...open]) stop(tx)
  })
  window.addEventListener('pageshow', (e) => { if (e.persisted) window.location.reload() })
}
