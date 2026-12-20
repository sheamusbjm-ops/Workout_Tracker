import { Page } from '../components/Page'

const ITEMS = [
  { href: '#/exercises', title: 'Exercises', note: 'Your library, form notes, muscles', icon: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01' },
  { href: '#/splits', title: 'Split and days', note: 'Edit your program', icon: 'M4 5h16v14H4zM4 10h16M10 10v9' },
  { href: '#/profiles', title: 'Lifters', note: 'Switch or add a training partner', icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.8.7 3 2.6 3.5 5.2' },
  { href: '#/import', title: 'Import from Hevy', note: 'Workouts and measurements CSV', icon: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19h16' },
  { href: '#/settings', title: 'Settings', note: 'Units, timer, sounds, backup', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
]

export function More() {
  return (
    <Page title="More">
      <ul className="divide-y divide-zinc-800/70 overflow-hidden rounded-2xl bg-zinc-900">
        {ITEMS.map((it) => (
          <li key={it.href}>
            <a href={it.href} className="flex min-h-16 items-center gap-4 px-4 active:bg-zinc-800">
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-zinc-300" fill="none" stroke="currentColor" strokeWidth={1.7}
                strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={it.icon} /></svg>
              <span className="flex-1">
                <span className="block font-medium">{it.title}</span>
                <span className="block text-sm text-zinc-400">{it.note}</span>
              </span>
              <span className="text-zinc-500" aria-hidden>›</span>
            </a>
          </li>
        ))}
      </ul>
    </Page>
  )
}
