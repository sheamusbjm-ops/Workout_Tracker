import { BottomNav } from './components/BottomNav'
import { Placeholder } from './pages/Placeholder'
import { Settings } from './pages/Settings'
import { Train } from './pages/Train'
import { useHashRoute } from './useHashRoute'

function Screen({ route }: { route: string }) {
  if (route.startsWith('/history')) return <Placeholder title="History" note="No workouts yet." />
  if (route.startsWith('/progress')) return <Placeholder title="Progress" note="Charts appear once you have logged a few workouts." />
  if (route.startsWith('/exercises')) return <Placeholder title="Exercises" note="The exercise library arrives in milestone 2." />
  if (route.startsWith('/settings')) return <Settings />
  return <Train />
}

export default function App() {
  const route = useHashRoute()
  return (
    <div className="min-h-full bg-slate-900 text-slate-100">
      <Screen route={route} />
      <BottomNav route={route} />
    </div>
  )
}
