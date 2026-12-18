import { BottomNav } from './components/BottomNav'
import { Empty, Page } from './components/Page'
import { DayEdit } from './pages/DayEdit'
import { History } from './pages/History'
import { HistoryDetail } from './pages/HistoryDetail'
import { LogPast } from './pages/LogPast'
import { ExerciseEdit } from './pages/ExerciseEdit'
import { Exercises } from './pages/Exercises'
import { Settings } from './pages/Settings'
import { SplitEdit } from './pages/SplitEdit'
import { Splits } from './pages/Splits'
import { Train } from './pages/Train'
import { Workout } from './pages/Workout'
import { RestBar, RestTimerProvider } from './components/RestTimer'
import { useSettings } from './db/settings'
import { useHashRoute } from './useHashRoute'

function Screen({ route }: { route: string }) {
  const [, section, param] = route.split('/')
  const num = param && /^\d+$/.test(param) ? Number(param) : null
  switch (section) {
    case 'history': return num ? <HistoryDetail id={num} /> : <History />
    case 'log-past': return <LogPast />
    case 'progress': return <Page title="Progress"><Empty>Charts appear once you have logged a few workouts.</Empty></Page>
    case 'exercises':
      if (param === 'new') return <ExerciseEdit id={null} />
      if (num) return <ExerciseEdit id={num} />
      return <Exercises />
    case 'splits': return num ? <SplitEdit id={num} /> : <Splits />
    case 'day': return num ? <DayEdit id={num} /> : <Splits />
    case 'workout': return num ? <Workout id={num} /> : <Train />
    case 'settings': return <Settings />
    default: return <Train />
  }
}

export default function App() {
  const route = useHashRoute()
  const settings = useSettings()
  return (
    <RestTimerProvider sound={settings.restSound}>
      <div className="min-h-full bg-slate-900 text-slate-100">
        <Screen key={route} route={route} />
        <RestBar />
        <BottomNav route={route} />
      </div>
    </RestTimerProvider>
  )
}
