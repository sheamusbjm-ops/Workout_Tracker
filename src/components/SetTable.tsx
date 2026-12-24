import { useEffect, useRef } from 'react'
import type { SetType, WorkoutSet } from '../db/types'
import { fmtWeight } from '../format'
import type { PastSet } from '../logic/prefill'
import { setStatus } from '../logic/workoutFocus'
import { Check } from './kit'

export const TYPE_LABEL: Record<SetType, string> = { normal: 'Normal', warmup: 'Warm-up', drop: 'Drop set', failure: 'To failure' }
const TYPE_LETTER: Record<SetType, string> = { normal: '', warmup: 'W', drop: 'D', failure: 'F' }

/** weight × reps with the × lined up from row to row. A unit shows only when it isn't the column's. */
function Lift({ s, unit }: { s: PastSet; unit: string }) {
  if (s.weight === null && s.reps === null) return <Dash />
  return (
    <span className="grid grid-cols-[1fr_1.25rem_minmax(2ch,auto)] items-baseline text-right tabular-nums">
      <span>{s.weight === null ? 'BW' : fmtWeight(s.weight)}{s.weight !== null && s.unit !== unit && <small> {s.unit}</small>}</span>
      <span className="text-center text-dim">×</span>
      <span>{s.reps ?? '–'}</span>
    </span>
  )
}

function Cardio({ s }: { s: PastSet }) {
  if (s.duration_seconds == null && s.distance == null) return <Dash />
  return (
    <span className="block text-right tabular-nums">
      {s.duration_seconds == null ? '–' : `${Math.round(s.duration_seconds / 6) / 10} min`}
      {s.distance != null && <span className="block text-sm text-dim">{fmtWeight(s.distance)} {s.unit === 'kg' ? 'km' : 'mi'}</span>}
    </span>
  )
}

const blank = (s: WorkoutSet) => s.weight === null && s.reps === null && s.duration_seconds === null && s.distance === null
const Dash = () => <span className="block text-right text-dim"><span aria-hidden>–</span><span className="sr-only">none</span></span>
const COLS = 'grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-x-2'

export function SetTable({ sets, previous, current, over, cardio, assisted, onPick, onToggle }: {
  sets: WorkoutSet[]; previous: PastSet[] | undefined; current: number | undefined; /** a finished workout being edited */ over: boolean; cardio: boolean; assisted: boolean
  onPick: (id: number) => void; onToggle: (s: WorkoutSet) => void
}) {
  const unit = sets[0]?.unit ?? 'lb'
  const row = useRef<HTMLLIElement>(null)
  // On small phones the controls can cover the next set, above all once the rest timer opens.
  useEffect(() => { row.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [current])
  const head = (t: string) => (cardio ? t : <>{t}<span className="font-normal"> {unit}</span></>)
  return (
    <div>
      <div aria-hidden className={`${COLS} pb-2 text-sm text-dim`}>
        <span>Set</span><span className="text-right">{head('Previous')}</span><span className="text-right">{head('Current')}</span><span />
      </div>
      <ol aria-label={`Sets${assisted ? ', weight is assistance' : ''}`} className="divide-y divide-line border-y border-line">
        {sets.map((s) => {
          const prev = previous?.[s.set_index]
          const on = s.id === current
          const status = setStatus(sets, s.id, current, over)
          const Value = cardio ? Cardio : Lift
          return (
            <li key={s.id} ref={on ? row : undefined}
              className={`relative isolate flex scroll-mt-20 scroll-mb-72 items-center ${on ? 'before:absolute before:-inset-x-2 before:inset-y-0 before:-z-10 before:rounded-lg before:bg-raised' : ''}`}>
              <button type="button" aria-current={on ? 'true' : undefined} onClick={() => onPick(s.id)}
                className="grid min-h-13 flex-1 grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2 text-left">
                <span className={on ? 'font-semibold' : ''}>
                  <span className="sr-only">Set </span>{s.set_index + 1}
                  {TYPE_LETTER[s.type] && <span className="ml-1 text-sm text-dim" aria-label={TYPE_LABEL[s.type]}>{TYPE_LETTER[s.type]}</span>}
                </span>
                <span className="text-dim"><span className="sr-only">Previous </span>{prev ? <Value s={prev} unit={unit} /> : <Dash />}</span>
                {/* Saved numbers are bright and bold, the rest are grey. Each also says so in words, so nobody has to go by color. */}
                <span className={s.completed ? 'font-semibold' : 'text-dim'}>
                  <span className="sr-only">Current </span><Value s={s} unit={unit} />
                  {(s.completed || s.rpe !== null || !blank(s)) && (
                    <span className="flex flex-wrap justify-end gap-x-2 text-sm font-normal text-dim">
                      {(s.completed || !blank(s)) && <span className={status === 'Not saved' ? 'font-semibold text-soft' : ''}>{status}</span>}
                      {s.rpe !== null && <span className="whitespace-nowrap">RPE {s.rpe}</span>}
                    </span>
                  )}
                </span>
              </button>
              <button type="button" aria-pressed={s.completed} aria-label={s.completed ? `Set ${s.set_index + 1} saved. Mark as not done` : `Save set ${s.set_index + 1}`}
                onClick={() => onToggle(s)} className="ml-2 flex h-11 w-11 shrink-0 items-center justify-center">
                {s.completed ? <span className="flex h-7 w-7 items-center justify-center rounded-full bg-soft text-ink"><Check className="h-4 w-4" /></span>
                  : <span className="h-7 w-7 rounded-full border-2 border-dim/60" />}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
