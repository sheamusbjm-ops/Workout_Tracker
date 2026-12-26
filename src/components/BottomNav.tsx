const tabs = [
  { path: '/', label: 'Train', icon: 'M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12' },
  { path: '/food', label: 'Food', icon: 'M7 3v7M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 10v11M17 21v-7M17 14c-2 0-3-1.8-3-5s1.3-6 3-6v11z' },
  { path: '/coach', label: 'Coach', icon: 'M4 5h16v11.5h-8.5L7 20.5v-4H4zM8.5 9h7M8.5 12.5h4.5' },
  { path: '/progress', label: 'Progress', icon: 'M4 19h16M5 15l4.5-4.5 3.5 3L19 7M15 7h4v4' },
  { path: '/more', label: 'More', icon: 'M5 12h.01M12 12h.01M19 12h.01' },
]

export function BottomNav({ route, coach }: { route: string; coach: boolean }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink/95 backdrop-blur pb-safe">
      <ul className="mx-auto flex max-w-xl">
        {tabs.filter((t) => coach || t.path !== '/coach').map((t) => {
          const active = t.path === '/' ? route === '/' || route.startsWith('/workout') || route.startsWith('/done') || route.startsWith('/gym')
            : route.startsWith(t.path) || (t.path === '/progress' && /^\/(lift|muscles|history|log-past)/.test(route))
              || (t.path === '/more' && /^\/(exercises|settings|import|splits|day|profile|health|privacy)/.test(route))
          return (
            <li key={t.path} className="flex-1">
              <a
                href={`#${t.path}`}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-[13px] ${
                  active ? 'font-semibold text-soft' : 'text-dim'
                }`}
              >
                {active && <span aria-hidden className="absolute -top-px h-[3px] w-7 rounded-full bg-mark" />}
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={t.path === '/more' ? 3 : 1.7}
                  strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
                {t.label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
