import { useState } from 'react'
import { buildReminderIcs, WEEKDAYS, type Weekday } from '../logic/ics'
import { saveFile } from '../download'
import { isNativeApp, WEBSITE_URL } from '../platform'
import { Button, TextInput } from './ui'

const LABELS: Record<Weekday, string> = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' }

export function ReminderSection() {
  const [days, setDays] = useState<Weekday[]>(['MO', 'TU', 'TH', 'FR', 'SA'])
  const [time, setTime] = useState('17:30')
  const [msg, setMsg] = useState('')
  const toggle = (d: Weekday) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])

  async function create() {
    try {
      const appUrl = isNativeApp() ? WEBSITE_URL : `${location.origin}${location.pathname}`
      const ics = buildReminderIcs({
        days, time, durationMinutes: 75, appUrl, from: new Date(), now: new Date(),
        uid: `${crypto.randomUUID()}@workout-tracker`,
      })
      const r = await saveFile('gym-reminder.ics', 'text/calendar', ics)
      if (r !== 'cancelled') setMsg('Open the file to add the reminder to your calendar. The event links back to this app.')
    } catch (e) { setMsg((e as Error).message) }
  }

  return (
    <section className="mb-4 space-y-3 rounded-xl bg-zinc-900 p-4">
      <h2 className="text-lg font-semibold">Gym reminder</h2>
      <p className="text-sm text-zinc-400">Adds a repeating event to your phone’s calendar. (Web push isn’t reliable on iPhone.)</p>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((d) => (
          <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => toggle(d)}
            className={`h-11 rounded-lg text-sm ${days.includes(d) ? 'bg-zinc-100 text-zinc-950' : 'bg-zinc-800'}`}>{LABELS[d]}</button>
        ))}
      </div>
      <label className="flex items-center gap-3"><span className="text-sm">Time</span>
        <TextInput type="time" value={time} onChange={(e) => setTime(e.target.value)} className="flex-1" />
      </label>
      <Button className="w-full" disabled={days.length === 0} onClick={create}>Add to calendar (.ics)</Button>
      {msg && <p role="status" className="text-sm text-amber-100">{msg}</p>}
    </section>
  )
}
