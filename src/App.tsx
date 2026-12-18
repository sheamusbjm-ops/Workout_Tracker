import { BottomNav } from './components/BottomNav'
import { Empty, Page } from './components/Page'
import { DayEdit } from './pages/DayEdit'
import { ExerciseEdit } from './pages/ExerciseEdit'
import { Exercises } from './pages/Exercises'
import { Settings } from './pages/Settings'
import { SplitEdit } from './pages/SplitEdit'
import { Splits } from './pages/Splits'
import { Train } from './pages/Train'
import { useHashRoute } from './useHashRoute'

function Screen({ route }: { route: string }) {
  const [, section, param] = route.split('/')
  const num = param && /^\d+$/.test(param) ? Number(param) : null
  switch (section) {
    case 'history': return <Page title="History"><Empty>No workouts yet.</Empty></Page>
    case 'progress': return <Page title="Progress"><Empty>Charts appear once you have logged a few workouts.</Empty></Page>
    case 'exercises':
      if (param === 'new') return <ExerciseEdit id={null} />
      if (num) return <ExerciseEdit id={num} />
      return <Exercises />
    case 'splits': return num ? <SplitEdit id={num} /> : <Splits />
    case 'day': return num ? <DayEdit id={num} /> : <Splits />
    case 'settings': return <Settings />
    default: return <Train />
  }
}

export default function App() {
  const route = useHashRoute()
  return (
    <div className="min-h-full bg-slate-900 text-slate-100">
      <Screen key={route} route={route} />
      <BottomNav route={route} />
    </div>
  )
}
