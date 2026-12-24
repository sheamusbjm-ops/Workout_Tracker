import type { WorkoutDB } from './db'

/**
 * Safari keeps a page you leave frozen in memory. If it was in the middle of reading, its lock on the storage stays,
 * and the next copy of the app waits for it forever. So a page being put away stops its unfinished reads, and starts
 * fresh if it is brought back. Writes are left to finish: they are short, and stopping one would lose data.
 */
export function letGoWhenLeaving(db: WorkoutDB) {
  if (typeof window === 'undefined') return
  const reading = new Set<IDBTransaction>()
  db.use({
    stack: 'dbcore', name: 'letGoWhenLeaving',
    create: (core) => ({
      ...core,
      transaction(tables, mode, options) {
        const tx = core.transaction(tables, mode, options) as IDBTransaction
        if (mode === 'readonly') {
          reading.add(tx)
          for (const over of ['complete', 'abort', 'error']) tx.addEventListener(over, () => reading.delete(tx))
        }
        return tx
      },
    }),
  })
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) return
    for (const tx of [...reading]) try { tx.abort() } catch { /* it had just finished */ }
  })
  window.addEventListener('pageshow', (e) => { if (e.persisted) window.location.reload() })
}
