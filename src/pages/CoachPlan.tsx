import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type ReactNode } from 'react'
import { ActionButton, cardClass, Eyebrow, Hero, QuietButton } from '../components/kit'
import { HealthNote } from '../components/HealthNote'
import { Page } from '../components/Page'
import { BackLink, Button } from '../components/ui'
import { acceptProposal, getChanges, skipProposal, undoChange } from '../db/coach'
import { loadSnapshot } from '../db/coachData'
import { targetsNow } from '../db/coachPlan'
import type { ChangeProposal, Goal } from '../db/types'
import { fmtWeight, plural } from '../format'
import { addDays, DAY_MS, inLightWeek, isMinor, listWords, type CoachPlan as Plan, type CoachSnapshot } from '../logic/coachData'
import { muscleName } from '../logic/coachChanges'
import { buildPlan, PLAN_GOALS, PLAN_LENGTHS, planCheck, planProposal, planState, weekFrom, weekPlans, type LiftTarget, type WeekPlan } from '../logic/coachPlan'

const date = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const back = <BackLink href="#/coach">Coach</BackLink>

/** The training plan: set one up, follow it, or look back on it. */
export function CoachPlan() {
  const [now] = useState(() => Date.now())
  const data = useLiveQuery(async () => {
    const loaded = await loadSnapshot(now)
    return loaded && { ...loaded, decided: new Set((await getChanges(loaded.profileId)).filter((c) => c.status !== 'proposed').map((c) => c.key)) }
  }, [now])
  const [again, setAgain] = useState(false)
  if (!data) return <Page title="Your plan" back={back}>{null}</Page>
  const { snapshot: s, profileId } = data
  const state = planState(s)
  if (state === 'running' && !again) return <Running s={s} p={s.plan!} profileId={profileId} decided={data.decided} onNew={() => setAgain(true)} />
  if (state === 'finished' && !again && s.plan!.until > now - 28 * DAY_MS) return <Finished s={s} p={s.plan!} onNew={() => setAgain(true)} />
  return <Setup s={s} profileId={profileId} replacing={state === 'running'} onDone={() => { setAgain(false); window.scrollTo(0, 0) }} onCancel={again ? () => setAgain(false) : undefined} />
}

// ---- Setting one up ----

const FOCUS: { label: string; muscles: string[] }[] = [
  { label: 'Chest', muscles: ['chest'] }, { label: 'Back', muscles: ['lats', 'upper_back'] }, { label: 'Shoulders', muscles: ['side_delts', 'rear_delts'] },
  { label: 'Arms', muscles: ['biceps', 'triceps'] }, { label: 'Legs', muscles: ['quads', 'hamstrings'] }, { label: 'Glutes', muscles: ['glutes'] },
]

function Setup({ s, profileId, replacing, onDone, onCancel }: { s: CoachSnapshot; profileId: number; replacing: boolean; onDone: () => void; onCancel?: () => void }) {
  const [goal, setGoal] = useState<Goal | undefined>(undefined)
  const [weeks, setWeeks] = useState(8)
  const [perWeek, setPerWeek] = useState<number | undefined>(undefined)
  const [focus, setFocus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const draft = useMemo(() => buildPlan(s, { goal, weeks, perWeek, focus: FOCUS.find((f) => f.label === focus)?.muscles }), [s, goal, weeks, perWeek, focus])
  if (!draft) {
    return (
      <Page title="Your plan" back={back}>
        <p className="text-soft">I build plans on top of your own routine, and yours has no lifts yet.</p>
        <a href="#/splits" className="mt-4 flex min-h-13 items-center justify-center rounded-xl bg-raised font-medium">Set up your split</a>
      </Page>
    )
  }
  const { plan, why, heads } = draft
  const goals = (Object.keys(PLAN_GOALS) as Goal[]).filter((g) => !isMinor(s.profile) || (g !== 'fat_loss' && g !== 'recomp'))

  async function start() {
    if (busy) return
    setBusy(true); setProblem('')
    try {
      if ((await acceptProposal(profileId, planProposal(draft!, s))) === 'applied') onDone()
      else setProblem('Your routine changed while you were looking at this. Go back and open it again.')
    } catch { setProblem('That couldn\'t be saved. Check that your phone has free space, then try again.') } finally { setBusy(false) }
  }

  return (
    <Page title="Your plan" back={back}>
      <p className="-mt-2 text-dim">Built on your own routine. I set each workout's weights and tell you why.</p>
      <Choice label="Goal">{goals.map((g) => <Chip key={g} on={plan.goal === g} onClick={() => setGoal(g)}>{PLAN_GOALS[g]}</Chip>)}</Choice>
      <Choice label="Length">{PLAN_LENGTHS.map((n) => <Chip key={n} on={weeks === n} onClick={() => setWeeks(n)}>{n} weeks</Chip>)}</Choice>
      <Choice label="Workouts a week">{[2, 3, 4, 5, 6].map((n) => <Chip key={n} on={plan.perWeek === n} onClick={() => setPerWeek(n)}>{n}</Chip>)}</Choice>
      <Choice label="Bring up (optional)">{FOCUS.map((f) => <Chip key={f.label} on={focus === f.label} onClick={() => setFocus(focus === f.label ? null : f.label)}>{f.label}</Chip>)}</Choice>

      <h2 className="mt-8 text-xl font-bold">Week by week</h2>
      <Weeks weeks={weekPlans(plan, (id) => s.exercises.get(id)?.name ?? 'a lift')} />
      <Why why={why} heads={heads} open />

      <div className="mt-6">
        <ActionButton disabled={busy} onClick={start}>Start this plan</ActionButton>
        <p className="mt-2 text-center text-sm text-dim">
          {plan.ranges.length > 0 && 'It changes the rep range on the lifts named above, and puts them back if you stop. '}
          {replacing ? 'This ends the plan you\'re on now.' : 'Starts today. You can stop any time.'}
        </p>
        {problem && <p role="alert" className="mt-2 text-center text-sm">{problem}</p>}
        <HealthNote className="mt-3 text-center" />
        {onCancel && <QuietButton className="mt-3 w-full" onClick={onCancel}>Go back</QuietButton>}
      </div>
    </Page>
  )
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return <fieldset className="mt-5"><legend className="text-sm font-medium text-dim">{label}</legend><div className="mt-2 flex flex-wrap gap-2">{children}</div></fieldset>
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-11 min-w-11 rounded-full px-4 text-sm active:brightness-125 ${on ? 'bg-soft font-semibold text-ink' : 'bg-raised text-soft'}`}>{children}</button>
  )
}

function Weeks({ weeks, from, current }: { weeks: readonly WeekPlan[]; from?: Plan; current?: number }) {
  return (
    <ol className="mt-2 divide-y divide-line rounded-2xl bg-raised px-4">
      {weeks.map((w) => (
        <li key={w.week} aria-current={w.week === current ? 'step' : undefined} className={`flex gap-4 py-3 ${current !== undefined && w.week < current ? 'opacity-60' : ''}`}>
          <span className={`w-7 shrink-0 text-xl font-bold tabular-nums ${w.week === current ? 'text-mark' : w.kind === 'light' ? 'text-dim' : ''}`}><span className="sr-only">Week </span>{w.week}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{w.title}</span>
              {from && <span className="shrink-0 text-xs text-dim">{w.week === current ? 'This week' : date(weekFrom(from, w.week))}</span>}</span>
            <span className="block text-sm text-dim">{w.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

function Why({ why, heads, open = false }: { why: readonly string[]; heads: readonly string[]; open?: boolean }) {
  return <>
    {heads.length > 0 && (
      <section className={`${cardClass} mt-3`}>
        <h2 className="font-semibold">Good to know</h2>
        <ul className="mt-2 space-y-2 text-sm text-soft">{heads.map((h) => <li key={h}>{h}</li>)}</ul>
      </section>
    )}
    <details open={open} className={`${cardClass} mt-3`}>
      <summary className="min-h-6 cursor-pointer font-semibold">Why this plan</summary>
      <ul className="mt-2 space-y-2 text-sm text-soft">{why.map((h) => <li key={h}>{h}</li>)}</ul>
    </details>
  </>
}

// ---- Following it ----

function Running({ s, p, profileId, decided, onNew }: { s: CoachSnapshot; p: Plan; profileId: number; decided: ReadonlySet<string>; onNew: () => void }) {
  const check = planCheck(s, p)
  const name = (id: number) => s.exercises.get(id)?.name ?? 'a lift'
  const weeks = weekPlans(p, name)
  const week = weeks[check.week - 1]
  const day = s.routine.find((d) => d.id === s.nextDayId)
  const light = inLightWeek(s, s.now)
  const targets = day ? targetsNow(s, p, day.id) : []
  const up = check.lifts.filter((l) => l.percent >= 1)

  return (
    <Page title="Your plan" back={back}>
      <Hero>
        <Eyebrow>Week {check.week} of {p.weeks}</Eyebrow>
        <h2 className="mt-1.5 text-3xl font-bold tracking-tight">{week.title}</h2>
        <p className="mt-1 text-dim">{week.detail}</p>
        <Bar p={p} week={check.week} />
        <p className="mt-3 text-sm text-dim">{PLAN_GOALS[p.goal]}{p.focus.length > 0 && `, with extra ${listWords(p.focus.map(muscleName))} work`}. Ends {date(addDays(p.until, -1))}.</p>
      </Hero>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat value={`${check.thisWeek}/${p.perWeek}`} label="workouts this plan week" />
        {check.planned > 0 ? <Stat value={`${check.done}/${check.planned}`} label="in the weeks before" /> : <Stat value={String(p.weeks - check.week)} label={p.weeks - check.week === 1 ? 'week to go after this' : 'weeks to go after this'} />}
      </div>

      {check.proposal && !decided.has(check.proposal.key) && <Suggestion p={check.proposal} profileId={profileId} />}

      {day && (
        <section className="mt-7">
          <h2 className="text-xl font-bold">Next: {day.label}</h2>
          <p className="mt-0.5 text-sm text-dim">{light ? 'A light week, so every lift comes in with fewer sets and less weight.' : 'Filled in when you start. Change any number you like.'}</p>
          {targets.length > 0 && <ul className="mt-2 divide-y divide-line rounded-2xl bg-raised px-4">{targets.map((t) => <Target key={t.exerciseId} t={t} name={name(t.exerciseId)} />)}</ul>}
          <a href="#/" className="mt-3 flex min-h-13 items-center justify-center rounded-xl bg-accent font-semibold text-on-accent active:brightness-90">Go to Train</a>
        </section>
      )}

      {up.length > 0 && (
        <section className="mt-7">
          <h2 className="text-xl font-bold">Stronger since you started</h2>
          <ul className="mt-2 divide-y divide-line rounded-2xl bg-raised px-4">
            {up.slice(0, 4).map((l) => <li key={l.exerciseId} className="flex min-h-12 items-center justify-between gap-3 py-2"><span>{name(l.exerciseId)}</span><span className="font-semibold tabular-nums">+{l.percent}%</span></li>)}
          </ul>
          <p className="mt-1.5 text-xs text-dim">Best estimated one-rep max, against the six weeks before the plan.</p>
        </section>
      )}

      <h2 className="mt-7 text-xl font-bold">All weeks</h2>
      <Weeks weeks={weeks} from={p} current={check.week} />

      <div className="mt-6 grid grid-cols-2 gap-2">
        <QuietButton onClick={onNew}>Make a new plan</QuietButton>
        <QuietButton onClick={() => { if (confirm('Stop this plan? Your workouts and routine stay, and SHEA stops setting your weights.')) void undoChange(p.id) }}>Stop this plan</QuietButton>
      </div>
    </Page>
  )
}

function Bar({ p, week }: { p: Plan; week: number }) {
  return (
    <div className="mt-4 flex gap-1" aria-hidden>
      {Array.from({ length: p.weeks }, (_, i) => i + 1).map((w) => (
        <span key={w} className={`flex-1 self-end rounded-full ${p.light.includes(w) ? 'h-1' : 'h-2'} ${w < week ? 'bg-soft' : w === week ? 'bg-mark' : 'bg-line'}`} />
      ))}
    </div>
  )
}

function Target({ t, name }: { t: LiftTarget; name: string }) {
  const w = (n: number | null) => (n === null ? 'Bodyweight' : `${fmtWeight(n)} ${t.unit}`)
  const moved = t.from !== null && t.to !== null && t.from !== t.to
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{name}</span>
        <span className="shrink-0 text-right tabular-nums">
          {t.kind === 'new' ? <span className="text-dim">First time</span> : moved
            ? <><span className="text-dim">{fmtWeight(t.from!)}</span><span aria-hidden className="text-dim"> → </span><span className="sr-only"> to </span><span className="font-semibold">{w(t.to)}</span></>
            : w(t.to)}
        </span>
      </div>
      <p className="mt-0.5 text-sm text-dim">{t.reason}</p>
    </li>
  )
}

/** A change to the plan. Nothing moves until it is accepted. */
function Suggestion({ p, profileId }: { p: ChangeProposal; profileId: number }) {
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } finally { setBusy(false) } }
  return (
    <section aria-label="Suggestion from SHEA" className="mt-3 rounded-2xl border border-line bg-raised p-4">
      <h2 className="font-semibold">{p.title}?</h2>
      <p className="mt-1 text-sm text-dim">{p.reason}</p>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" disabled={busy} onClick={() => run(() => acceptProposal(profileId, p))}>Make this change</Button>
        <Button disabled={busy} onClick={() => run(() => skipProposal(profileId, p))}>Not now</Button>
      </div>
    </section>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return <div className="rounded-2xl bg-raised p-3"><div className="text-2xl font-bold tracking-tight tabular-nums">{value}</div><div className="mt-0.5 text-xs text-dim">{label}</div></div>
}

// ---- Looking back ----

function Finished({ s, p, onNew }: { s: CoachSnapshot; p: Plan; onNew: () => void }) {
  const check = planCheck(s, p)
  const share = check.done / check.planned
  const up = check.lifts.filter((l) => l.percent >= 1)
  return (
    <Page title="Your plan" back={back}>
      <Hero>
        <Eyebrow>Plan finished</Eyebrow>
        <h2 className="mt-1.5 text-3xl font-bold tracking-tight">{share >= 0.85 ? `${p.weeks} weeks, done right` : `${p.weeks} weeks done`}</h2>
        <p className="mt-1 text-dim">{plural(check.done, 'workout')} of {check.planned} planned. {share < 0.7 ? 'The next plan can ask for fewer days, so it fits your week.' : up.length > 0 ? `${plural(up.length, 'lift')} went up.` : ''}</p>
        <ActionButton className="mt-4" onClick={onNew}>Plan the next one</ActionButton>
      </Hero>
      {up.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-2xl bg-raised px-4">
          {up.slice(0, 6).map((l) => <li key={l.exerciseId} className="flex min-h-12 items-center justify-between gap-3 py-2"><span>{s.exercises.get(l.exerciseId)?.name}</span><span className="font-semibold tabular-nums">+{l.percent}%</span></li>)}
        </ul>
      )}
    </Page>
  )
}
