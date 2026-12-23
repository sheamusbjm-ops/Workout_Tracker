import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { ensureBeginnerProgram } from '../db/beginner'
import { getActiveProfile } from '../db/profile'
import { createSplit, deleteSplit, setActiveSplit, SPLIT_TEMPLATES } from '../db/repo'
import { Page } from '../components/Page'
import { BackLink, Button } from '../components/ui'

export function Splits() {
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    const splits = await db.splits.toArray()
    const counts = await Promise.all(splits.map((s) => db.split_days.where('split_id').equals(s.id).count()))
    return { profile, splits: splits.map((s, i) => ({ ...s, days: counts[i] })) }
  }, [])
  if (!data?.profile) return null
  const { profile, splits } = data

  return (
    <Page title="Splits" back={<BackLink href="#/more">More</BackLink>}>
      <ul className="space-y-3">
        {splits.map((s) => {
          const active = s.id === profile.split_id
          return (
            <li key={s.id} className="rounded-xl bg-zinc-900 p-4">
              <a href={`#/splits/${s.id}`} className="block">
                <span className="text-lg font-semibold">{s.name}</span>
                {active && <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-950">active</span>}
                <span className="block text-sm text-zinc-400">{s.days} day rotation</span>
              </a>
              {!active && (
                <div className="mt-3 flex gap-2">
                  <Button onClick={() => setActiveSplit(profile.id, s.id)}>Use this split</Button>
                  <Button variant="ghost" onClick={async () => { if (confirm(`Delete ${s.name}?`) && !(await deleteSplit(s.id))) alert('Another lifter on this phone still uses this split. See More, Your profile.') }}>Delete</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <h2 className="mt-8 mb-3 text-lg font-semibold">New split</h2>
      <Button className="mb-3 w-full" onClick={async () => { window.location.hash = `#/splits/${await ensureBeginnerProgram()}` }}>
        Beginner full body, with form tips
      </Button>
      <div className="grid grid-cols-2 gap-3">
        {SPLIT_TEMPLATES.map((t) => (
          <Button key={t.name} onClick={async () => {
            const id = await createSplit(t.name, t.days)
            window.location.hash = `#/splits/${id}`
          }}>{t.name}</Button>
        ))}
      </div>
    </Page>
  )
}
