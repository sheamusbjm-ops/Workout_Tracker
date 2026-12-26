import type { Muscle } from '../../db/muscles'
import type { SourceId } from './sources'

export interface Note {
  id: string
  /** short name, used on "did you mean" buttons */
  title: string
  /** ways people ask it; the closest match wins, so add a phrasing here when SHEA misses one */
  q: string[]
  text: string
  /** said instead to someone new to lifting */
  newer?: string
  /** said instead to someone under 18 */
  minor?: string
  /** "tell me more", "why", and extra depth for experienced lifters */
  more?: string
  /** health topics: no jokes, no training card */
  care?: boolean
  /** about losing or gaining weight: known adults only, and never after a talk about trouble with eating */
  weight?: boolean
  /** muscles or a lift this is about, so the person's own numbers can be added */
  muscles?: Muscle[]
  own?: 'volume' | 'stall'
  /** a question back, only where the answer changes the advice */
  ask?: { q: string; yes: string; no: string }
  chips?: string[]
  src?: SourceId
}
