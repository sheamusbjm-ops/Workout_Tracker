import { BottomNav } from './components/BottomNav'
import { DayEdit } from './pages/DayEdit'
import { History } from './pages/History'
import { HistoryDetail } from './pages/HistoryDetail'
import { LogPast } from './pages/LogPast'
import { Import } from './pages/Import'
import { Profiles } from './pages/Profiles'
import { Together } from './pages/Together'
import { Merge } from './pages/Merge'
import { Unmapped } from './pages/Unmapped'
import { More } from './pages/More'
import { WorkoutDone } from './pages/WorkoutDone'
import { lazy, Suspense } from 'react'

// Charts (Recharts) load on demand so the logging screens start fast.
const Progress = lazy(() => import('./pages/Progress').then((m) => ({ default: m.Progress })))
const LiftProgress = lazy(() => import('./pages/LiftProgress').then((m) => ({ default: m.LiftProgress })))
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
    case 'muscles': return <Progress tab="muscles" />
    case 'log-past': return <LogPast />
    case 'progress': return <Progress tab={param === 'volume' || param === 'body' || param === 'lifts' ? param : 'muscles'} />
    case 'lift': return num ? <LiftProgress id={num} /> : <Progress tab="lifts" />
    case 'exercises':
      if (param === 'new') return <ExerciseEdit id={null} />
      if (param === 'unmapped') return <Unmapped />
      if (param === 'merge') return <Merge />
      if (num) return <ExerciseEdit id={num} />
      return <Exercises />
    case 'splits': return num ? <SplitEdit id={num} /> : <Splits />
    case 'day': return num ? <DayEdit id={num} /> : <Splits />
    case 'workout': return num ? <Workout id={num} /> : <Train />
    case 'import': return <Import />
    case 'profiles': return <Profiles />
    case 'together': return <Together />
    case 'settings': return <Settings />
    case 'more': return <More />
    case 'done': return num ? <WorkoutDone id={num} /> : <Train />
    default: return <Train />
  }
}

export default function App() {
  const route = useHashRoute()
  const settings = useSettings()
  return (
    <RestTimerProvider sound={settings.restSound}>
      <div className="min-h-full bg-zinc-950 text-zinc-100">
        <Suspense fallback={null}><Screen key={route} route={route} /></Suspense>
        <RestBar />
        <BottomNav route={route} />
      </div>
    </RestTimerProvider>
  )
}
