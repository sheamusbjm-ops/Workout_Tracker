const tabs = [
  { path: '/', label: 'Train', icon: '🏋️' },
  { path: '/history', label: 'History', icon: '📅' },
  { path: '/progress', label: 'Progress', icon: '📈' },
  { path: '/exercises', label: 'Exercises', icon: '📚' },
  { path: '/settings', label: 'Settings', icon: '⚙️' },
]

export function BottomNav({ route }: { route: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-700 bg-slate-900/95 backdrop-blur pb-safe">
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((t) => {
          const active = t.path === '/' ? route === '/' || route.startsWith('/workout')
            : route.startsWith(t.path) || (t.path === '/progress' && route.startsWith('/lift'))
              || (t.path === '/history' && route.startsWith('/log-past'))
              || (t.path === '/settings' && route.startsWith('/import'))
          return (
            <li key={t.path} className="flex-1">
              <a
                href={`#${t.path}`}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs ${
                  active ? 'text-green-400' : 'text-slate-400'
                }`}
              >
                <span className="text-xl" aria-hidden>{t.icon}</span>
                {t.label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
