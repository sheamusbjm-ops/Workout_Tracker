import { useLiveQuery } from 'dexie-react-hooks'
import { ActionLink, Eyebrow, Hero, Section } from '../components/kit'
import { db } from '../db/db'
import { loadSnapshot } from '../db/coachData'
import { getActiveProfile } from '../db/profile'
import { plural } from '../format'
import { HealthNote } from '../components/HealthNote'
import { Page } from '../components/Page'

const SETUP = [
  { href: '#/profile', title: 'Your profile', note: 'What SHEA knows about you, units', icon: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.9-3.9 3.9-6 7.5-6s6.6 2.1 7.5 6' },
  { href: '#/exercises', title: 'Exercises', note: 'Your library, form notes, muscles', icon: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01' },
  { href: '#/splits', title: 'Split and days', note: 'Edit your program', icon: 'M4 5h16v14H4zM4 10h16M10 10v9' },
  { href: '#/settings', title: 'Settings', note: 'Colors, layout, features, timer, backup', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
]
const DATA = [
  { href: '#/health', title: 'Health data', note: 'Sleep, steps and heart rate from Apple Health', icon: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z' },
  { href: '#/import', title: 'Import from Hevy', note: 'Workouts and measurements CSV', icon: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19h16' },
  { href: '#/privacy', title: 'Privacy and safety', note: 'What stays on your phone, and what doesn’t', icon: 'M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6z' },
]

export function More() {
  return (
    <Page title="More">
      <RoutineCard />
      <Section title="Your setup"><Links items={SETUP} /></Section>
      <Section title="Your data"><Links items={DATA} /></Section>
      <HealthNote className="mt-4 px-1" />
    </Page>
  )
}

function RoutineCard() {
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    const split = profile?.split_id ? await db.splits.get(profile.split_id) : undefined
    const loaded = split && await loadSnapshot(Date.now(), db, 'workout')
    return split && loaded ? { split, days: loaded.snapshot.routine, next: loaded.snapshot.nextDayId } : null
  }, [])
  if (!data) return null
  const next = data.days.find((d) => d.id === data.next)
  return (
    <Hero>
      <Eyebrow>Your routine</Eyebrow>
      <h2 className="mt-1.5 break-words text-3xl font-bold leading-tight tracking-tight">{data.split.name}</h2>
      <p className="mt-1 text-dim">{plural(data.days.length, 'day')}{next && ` · ${next.label} is next`}</p>
      <ActionLink href={`#/splits/${data.split.id}`} className="mt-4">View routine</ActionLink>
    </Hero>
  )
}

function Links({ items }: { items: typeof SETUP }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-raised">
      {items.map((it) => (
        <li key={it.href}>
          <a href={it.href} className="flex min-h-16 items-center gap-4 px-4 py-2 active:bg-control">
            <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-soft" fill="none" stroke="currentColor" strokeWidth={1.7}
              strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={it.icon} /></svg>
            <span className="flex-1">
              <span className="block font-medium">{it.title}</span>
              <span className="block text-sm text-dim">{it.note}</span>
            </span>
            <span className="text-dim" aria-hidden>›</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
