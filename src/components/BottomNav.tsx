const tabs = [
  { path: '/', label: 'Train', icon: 'M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12' },
  { path: '/history', label: 'History', icon: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4' },
  { path: '/progress', label: 'Progress', icon: 'M4 19h16M5 15l4.5-4.5 3.5 3L19 7M15 7h4v4' },
  { path: '/more', label: 'More', icon: 'M5 12h.01M12 12h.01M19 12h.01' },
]

export function BottomNav({ route }: { route: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-900 bg-zinc-950/95 backdrop-blur pb-safe">
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((t) => {
          const active = t.path === '/' ? route === '/' || route.startsWith('/workout') || route.startsWith('/done')
            : route.startsWith(t.path) || (t.path === '/progress' && (route.startsWith('/lift') || route.startsWith('/muscles')))
              || (t.path === '/history' && route.startsWith('/log-past'))
              || (t.path === '/more' && /^\/(exercises|settings|import|splits|day|profiles)/.test(route))
          return (
            <li key={t.path} className="flex-1">
              <a
                href={`#${t.path}`}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs ${
                  active ? 'text-zinc-50' : 'text-zinc-500'
                }`}
              >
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
