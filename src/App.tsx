import { BottomNav } from './components/BottomNav'
import { Food } from './pages/Food'
import { EditFood, MyFoods } from './pages/MyFoods'
import { FoodTargets } from './pages/FoodTargets'
import { Privacy } from './pages/Privacy'
import { DayEdit } from './pages/DayEdit'
import { HistoryDetail } from './pages/HistoryDetail'
import { LogPast } from './pages/LogPast'
import { Import } from './pages/Import'
import { Profile } from './pages/Profile'
import { Health } from './pages/Health'
import { Interview } from './pages/Interview'
import { Merge } from './pages/Merge'
import { Unmapped } from './pages/Unmapped'
import { More } from './pages/More'
import { Wardrobe } from './pages/Wardrobe'
import { Coach } from './pages/Coach'
import { CoachPlan } from './pages/CoachPlan'
import { CoachWeek } from './pages/CoachWeek'
import { Character } from './pages/Character'
import { WorkoutDone } from './pages/WorkoutDone'
import { Progress } from './pages/Progress'
import { ErrorBoundary } from './components/ErrorBoundary'
import { lazyPage } from './lazyPage'
import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react'

// Charts (Recharts) load on demand so the logging screens start fast.
// My Gym loads on demand too: its pictures would slow every start down.
const MyGym = lazyPage(() => import('./pages/MyGym').then((m) => m.MyGym))
const GymStation = lazyPage(() => import('./pages/GymStation').then((m) => m.GymStation))
const LiftProgress = lazyPage(() => import('./pages/LiftProgress').then((m) => m.LiftProgress))
import { ExerciseEdit } from './pages/ExerciseEdit'
import { Exercises } from './pages/Exercises'
import { Settings } from './pages/Settings'
import { SplitEdit } from './pages/SplitEdit'
import { Splits } from './pages/Splits'
import { Train } from './pages/Train'
import { TrainList } from './pages/TrainList'
import { TurnedOff } from './pages/TurnedOff'
import { Workout } from './pages/Workout'
import { RestBar, RestTimerProvider } from './components/RestTimer'
import { rememberLook, useLoadedSettings, useSettings } from './db/settings'
import { layoutOf } from './logic/theme'
import { showTheme } from './showTheme'
import { useLiveQuery } from 'dexie-react-hooks'
import { getActiveProfile, useActiveProfile } from './db/profile'
import { PlayerLookContext } from './components/playerLookContext'
import { gymItem } from './logic/gym'
import { readLook } from './logic/look'
import { activeWorkout } from './db/session'
import { useHashRoute } from './useHashRoute'

function Home() {
  return layoutOf(useSettings().trainLayout).id === 'list' ? <TrainList /> : <Train />
}

function Screen({ route }: { route: string }) {
  const [, section, param, extra] = route.split('/')
  const { showGym, showCoach } = useSettings()
  const num = param && /^\d+$/.test(param) ? Number(param) : null
  switch (section) {
    case 'history': return num ? <HistoryDetail id={num} /> : <Progress tab="history" />
    case 'muscles': return <Progress tab="muscles" />
    case 'log-past': return <LogPast />
    case 'progress': return <Progress tab={param === 'body' || param === 'lifts' ? param : 'muscles'} />
    case 'lift': return num ? <LiftProgress id={num} /> : <Progress tab="lifts" />
    case 'exercises':
      if (param === 'new') return <ExerciseEdit id={null} />
      if (param === 'unmapped') return <Unmapped />
      if (param === 'merge') return <Merge />
      if (num) return <ExerciseEdit id={num} />
      return <Exercises />
    case 'splits': return num ? <SplitEdit id={num} /> : <Splits />
    case 'day': return num ? <DayEdit id={num} /> : <Splits />
    case 'workout': return num ? <Workout id={num} /> : <Home />
    case 'import': return <Import />
    case 'health': return <Health />
    case 'profile': return <Profile />
    case 'food':
      if (param === 'targets') return <FoodTargets />
      if (param === 'mine') return <MyFoods />
      if (param === 'new') return <EditFood id={null} />
      if (param === 'edit' && extra && /^\d+$/.test(extra)) return <EditFood id={Number(extra)} />
      return <Food />
    case 'settings': return <Settings open={param} />
    case 'more': return <More />
    case 'privacy': return <Privacy />
    case 'gym':
      if (!showGym) return <TurnedOff what="My Gym" />
      if (param === 'character') return <Character />
      if (param === 'wardrobe') return <Wardrobe />
      if (param === 'station') return <GymStation key={extra} id={extra} />
      // Equipment had pages of its own before.
      return param ? <GymStation key={param} id={gymItem(param)?.station} /> : <MyGym />
    case 'coach':
      if (!showCoach) return <TurnedOff what="Coach SHEA" />
      if (param === 'plan') return <CoachPlan />
      return param === 'week' ? <CoachWeek week={extra && /^\d+$/.test(extra) ? Number(extra) : null} /> : <Coach startInOptions={param === 'options'} />
    case 'done': return num ? <WorkoutDone id={num} fresh={extra === 'new'} /> : <Home />
    default: return <Home />
  }
}

/** Should the coach's interview take over the home screen? undefined while loading. */
function useInterviewDue(showCoach: boolean): boolean | undefined {
  return useLiveQuery(async () => {
    const p = await getActiveProfile()
    if (!p) return undefined
    if (!showCoach) return false
    if (p.interview_done_at !== null || p.interview_later_at !== null) return false
    // Never interrupt a workout, e.g. when the app updates itself mid-session.
    return !(await activeWorkout(p.id))
  }, [showCoach])
}

export default function App() {
  const profile = useActiveProfile()
  // Keyed by its text, so other profile changes don't redraw the player.
  const saved = profile && JSON.stringify(profile.player_look)
  const look = useMemo(() => (saved === undefined ? null : readLook(JSON.parse(saved))), [saved])
  return <PlayerLookContext value={look}><Screens /></PlayerLookContext>
}

function Screens() {
  const route = useHashRoute()
  const settings = useSettings()
  const loaded = useLoadedSettings()
  useEffect(() => { if (loaded) rememberLook(loaded) }, [loaded])
  useLayoutEffect(() => showTheme(route, settings.theme), [route, settings.theme])
  const interviewDue = useInterviewDue(settings.showCoach)
  const interview = settings.showCoach && (route === '/interview' || (route === '/' && interviewDue === true))
  if (route === '/' && interviewDue === undefined) return <div className="min-h-full bg-ink" />
  if (interview) return <div className="min-h-full bg-ink text-soft"><Interview /></div>
  return (
    <RestTimerProvider sound={settings.restSound}>
      <div className="min-h-full bg-ink text-soft">
        <ErrorBoundary key={route}><Suspense fallback={null}><Screen route={route} /></Suspense></ErrorBoundary>
        {/* The workout screen is full height and has its own rest timer. Minimizing it brings the tabs back. */}
        {!/^\/workout\/\d+$/.test(route) && <><RestBar /><BottomNav route={route} coach={settings.showCoach} /></>}
      </div>
    </RestTimerProvider>
  )
}
