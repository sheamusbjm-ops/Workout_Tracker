import { useState } from 'react'
import type { SetType, WorkoutSet } from '../db/types'
import { fmtWeight } from '../format'
import type { PastSet } from '../logic/prefill'
import { RPE_VALUES, rpeMeaning } from '../logic/rpe'
import { Row, Rows } from './kit'
import { TYPE_LABEL } from './SetTable'

/** Everything about the current set that isn't weight and reps. */
export function SetOptions({ set, prev, cardio, onChange, onSame, onRemove }: {
  set: WorkoutSet; prev: PastSet | undefined; cardio: boolean
  onChange: (c: Partial<WorkoutSet>) => void; onSame: () => void; onRemove: () => void
}) {
  const [rating, setRating] = useState(false)
  const n = set.set_index + 1
  const differs = !cardio && prev && (prev.weight !== set.weight || prev.reps !== set.reps)
  return (
    <Rows label={`Set ${n} options`}>
      {differs && (
        <Row title="Use previous numbers" value={`${prev.weight === null ? 'BW' : `${fmtWeight(prev.weight)} ${prev.unit}`} × ${prev.reps ?? '–'}`} onClick={onSame} />
      )}
      {!cardio && <>
        <li>
          <label className="flex min-h-13 items-center justify-between gap-4">
            <span>Set {n} type</span>
            <select value={set.type} onChange={(e) => onChange({ type: e.target.value as SetType })}
              className="h-11 rounded-lg bg-raised px-3 text-base text-soft outline-none focus-visible:ring-2 focus-visible:ring-soft">
              {(Object.keys(TYPE_LABEL) as SetType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </label>
        </li>
        <li>
          <button type="button" aria-expanded={rating} onClick={() => setRating(!rating)} className="flex min-h-13 w-full items-center justify-between gap-4 text-left active:bg-raised">
            <span>Set {n} effort<span className="block text-sm text-dim">RPE, how hard it was</span></span>
            <span className="tabular-nums">{set.rpe ?? 'Not rated'}</span>
          </button>
          {rating && (
            <div className="pb-3">
              <div className="grid grid-cols-5 gap-2" role="group" aria-label="RPE">
                {RPE_VALUES.map((v) => (
                  <button key={v} type="button" aria-pressed={set.rpe === v} onClick={() => { onChange({ rpe: v }); setRating(false) }}
                    className={`h-11 rounded-lg tabular-nums ${set.rpe === v ? 'bg-soft font-semibold text-ink' : 'bg-raised'}`}>{v}</button>
                ))}
                <button type="button" className="h-11 rounded-lg text-dim" onClick={() => { onChange({ rpe: null }); setRating(false) }}>Clear</button>
              </div>
              <p className="pt-2 text-sm text-dim">{set.rpe !== null ? `RPE ${set.rpe}: ${rpeMeaning(set.rpe)}` : '10 means nothing left, 8 means 2 reps left.'}</p>
            </div>
          )}
        </li>
      </>}
      <Row title={`Remove set ${n}`} onClick={onRemove} />
    </Rows>
  )
}
