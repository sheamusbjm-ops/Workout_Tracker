import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { ChangeCard } from '../components/ChangeCard'
import { CoachAvatar } from '../components/CoachAvatar'
import { useRestTimer } from '../components/RestTimer'
import { Button } from '../components/ui'
import { addMessage, clearMessages, getChanges, getMessages, saveProposal, weekOpened } from '../db/coach'
import { loadSnapshot } from '../db/coachData'
import { getActiveProfile } from '../db/profile'
import { updateProfile } from '../db/repo'
import { getSettings, setSetting } from '../db/settings'
import type { CoachChange, CoachMessage } from '../db/types'
import { aiEngine } from '../logic/coachAi'
import { aiChatState, chatSnapshot, lastFullWeek } from '../logic/coachData'
import { answer, shareableTurns, type EngineFailure } from '../logic/coachEngine'
import { NEVER_SENT, SENT_WITH_CHAT } from '../logic/coachFacts'
import { currentAge, parseAge } from '../logic/profile'
import { builtInEngine } from '../logic/coachRules'

const AI_URL = (import.meta.env.VITE_COACH_URL as string | undefined) || null
const STARTERS = ['What should I do today?', 'How was my week?', 'What am I ready to go up on?', 'Do I train back enough?']
const FAILED: Record<EngineFailure, string> = {
  offline: "You're offline, so this is the built-in coach.",
  limit: "AI chat has hit today's free limit, so this is the built-in coach.",
  error: "AI chat didn't answer, so this is the built-in coach.",
}

export function Coach() {
  const resting = useRestTimer().state !== null
  const [now] = useState(() => Date.now())
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [notice, setNotice] = useState('')
  const [options, setOptions] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const [messages, changes, opened] = await Promise.all([
      getMessages(profile.id), getChanges(profile.id), weekOpened(profile.id, lastFullWeek(now)),
    ])
    const { aiChat } = await getSettings()
    return { profile, messages, changes: new Map(changes.map((c) => [c.id, c])), opened, aiChat }
  }, [now])
  const count = data?.messages.length ?? 0
  useEffect(() => { if (count > 0) end.current?.scrollIntoView({ block: 'end' }) }, [count, thinking, notice])

  if (!data) return null
  const { profile, messages, changes, opened, aiChat } = data
  const ai = aiChatState(AI_URL !== null, currentAge(profile, now), aiChat)
  const aiOffered = ai !== 'hidden'
  const aiOn = ai === 'on'
  const last = messages.at(-1)

  async function send(raw: string) {
    const message = raw.trim()
    if (!message || thinking) return
    setText(''); setNotice(''); setThinking(true)
    try {
      await addMessage({ profile_id: profile.id, role: 'user', text: message })
      const loaded = await loadSnapshot()
      if (!loaded) return
      const { reply, engine, failure } = await answer({
        // The built-in coach's replies can be sent later as chat history, so it gets the same limited view.
        text: message, snapshot: chatSnapshot(loaded.snapshot), history: shareableTurns(messages),
        lastTopic: messages.findLast((m) => m.role === 'coach')?.topic ?? null,
      }, aiOn ? aiEngine(AI_URL!) : builtInEngine, builtInEngine)
      const changeId = reply.proposal ? await saveProposal(profile.id, reply.proposal, 'chat', null) : null
      await addMessage({
        profile_id: profile.id, role: 'coach', text: reply.text, links: reply.links, chips: reply.chips,
        topic: reply.topic, change_id: changeId, engine,
      })
      if (failure) setNotice(FAILED[failure])
    } catch {
      setText(message)
      setNotice("Something went wrong and I couldn't answer. Your message is back in the box, so try sending it again.")
    } finally { setThinking(false) }
  }

  return (
    <main className="mx-auto max-w-xl px-4 pt-safe pb-44">
      <header className="sticky top-0 z-10 -mx-4 flex items-center gap-3 bg-zinc-950/95 px-4 py-3 backdrop-blur">
        <CoachAvatar size={44} />
        <div className="flex-1">
          <h1 className="text-xl font-bold">SHEA</h1>
          <p className="text-sm text-zinc-400">{aiOn ? 'AI chat is on' : 'Answers from your log'}</p>
        </div>
        <button type="button" aria-expanded={options} onClick={() => setOptions(!options)} className="min-h-11 px-2 text-sm text-amber-200">
          {options ? 'Close' : 'Options'}
        </button>
      </header>

      {options && (
        <section className="mb-4 space-y-3 rounded-2xl bg-zinc-900 p-4 text-sm">
          {aiOffered && (
            <div className="flex items-center gap-3">
              <p className="flex-1"><span className="block font-medium">AI chat</span>
                <span className="text-zinc-400">{aiOn ? 'Messages and training facts go to our AI service.' : 'Off. Nothing leaves this phone.'}</span></p>
              <Button onClick={() => setSetting('aiChat', aiOn ? false : null)}>{aiOn ? 'Turn off' : 'Turn on'}</Button>
            </div>
          )}
          <a href="#/coach/look" className="flex min-h-11 items-center justify-between"><span className="font-medium">Change how SHEA looks</span><span className="text-zinc-500" aria-hidden>›</span></a>
          <Button className="w-full" disabled={count === 0}
            onClick={async () => { if (confirm('Clear this conversation? Your routine and logs stay.')) { await clearMessages(profile.id); setOptions(false) } }}>
            Clear conversation
          </Button>
        </section>
      )}

      <a href="#/coach/week" className="flex min-h-16 items-center gap-3 rounded-2xl bg-zinc-900 px-4 py-3 active:bg-zinc-800">
        <span className="flex-1">
          <span className="block font-semibold">Weekly summary</span>
          <span className="block text-sm text-zinc-400">{opened ? 'How last week went and what to change' : 'Last week is ready to read'}</span>
        </span>
        {!opened && <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden />}
        <span className="text-zinc-500" aria-hidden>›</span>
      </a>

      {ai === 'ask_age' && <AgeFirst profileId={profile.id} />}
      {ai === 'ask_consent' && <Consent />}

      <ol className="mt-5 space-y-4" aria-live="polite">
        {count === 0 && (
          <li className="flex justify-center"><CoachAvatar size={176} view="full" /></li>
        )}
        {count === 0 && (
          <li><CoachBubble text="I'm SHEA. I read your log and help you train smarter. Ask me anything about your workouts, or start with one of these." /></li>
        )}
        {messages.map((m) => <Message key={m.id} m={m} change={m.change_id !== null ? changes.get(m.change_id) : undefined} now={now} showEngine={AI_URL !== null} />)}
        {thinking && (
          <li className="flex items-end gap-2" aria-label="SHEA is writing">
            <CoachAvatar size={28} />
            <span className="flex gap-1 rounded-2xl bg-zinc-900 px-4 py-4">
              {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-400 motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />)}
            </span>
          </li>
        )}
      </ol>

      {!thinking && (count === 0 || (last?.role === 'coach' && last.chips.length > 0)) && (
        <div className="mt-3 flex flex-wrap gap-2 pl-9">
          {(count === 0 ? STARTERS : last!.chips).map((c) => (
            <button key={c} type="button" onClick={() => send(c)}
              className="min-h-10 rounded-full border border-zinc-700 px-4 text-left text-sm text-zinc-200 active:bg-zinc-800">{c}</button>
          ))}
        </div>
      )}
      {notice && <p role="status" className="mt-3 pl-9 text-sm text-zinc-400">{notice}</p>}
      <div ref={end} className="scroll-mb-44" />

      <form onSubmit={(e) => { e.preventDefault(); void send(text) }}
        className="fixed inset-x-0 z-10 border-t border-zinc-900 bg-zinc-950/95 backdrop-blur" style={{ bottom: `calc(${resting ? '9.5rem' : '4rem'} + env(safe-area-inset-bottom))` }}>
        <div className="mx-auto flex max-w-xl items-end gap-2 px-4 py-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} aria-label="Message SHEA" placeholder="Message SHEA"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text) } }}
            className="field-sizing-content max-h-32 min-h-12 flex-1 resize-none rounded-2xl bg-zinc-900 px-4 py-3 text-base outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-zinc-400" />
          <button type="submit" aria-label="Send" disabled={!text.trim() || thinking}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 disabled:opacity-40">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          </button>
        </div>
      </form>
    </main>
  )
}

function Message({ m, change, now, showEngine }: { m: CoachMessage; change: CoachChange | undefined; now: number; showEngine: boolean }) {
  if (m.role === 'user') {
    return <li className="flex justify-end"><p className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-zinc-100 px-4 py-2.5 text-zinc-950">{m.text}</p></li>
  }
  const source = m.engine === 'ai' ? 'AI. It can make mistakes.' : showEngine && m.engine === 'built-in' ? 'Built-in coach' : null
  return (
    <li className="space-y-2">
      <CoachBubble text={m.text} />
      <div className="space-y-2 pl-9 empty:hidden">
        {source && <p className="text-xs text-zinc-500">{source}</p>}
        {m.links.map((l) => <a key={l.href} href={l.href} className="block min-h-9 py-1 text-sm text-amber-200">{l.label} ›</a>)}
        {change && <ChangeCard change={change} now={now} />}
      </div>
    </li>
  )
}

function CoachBubble({ text }: { text: string }) {
  return (
    <div className="flex items-end gap-2">
      <CoachAvatar size={28} />
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-zinc-900 px-4 py-2.5 text-zinc-100">{text}</p>
    </div>
  )
}

/** AI chat is for ages 18 and up, so the age comes first. The built-in coach answers either way. */
function AgeFirst({ profileId }: { profileId: number }) {
  const [text, setText] = useState('')
  const age = parseAge(text)
  return (
    <section aria-label="AI chat" className="mt-3 rounded-2xl border border-zinc-700 bg-zinc-900 p-4">
      <h2 className="font-semibold">Want AI chat?</h2>
      <p className="mt-1 text-sm text-zinc-300">AI chat is for ages 18 and up, so I need your age first. It stays on this phone. You can keep using me without it.</p>
      <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (age !== null) await updateProfile(profileId, { age, age_at: Date.now() }) }}>
        <input value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" aria-label="Your age" placeholder="Your age"
          className="min-h-12 w-28 rounded-xl bg-zinc-800 px-4 text-zinc-100 placeholder:text-zinc-500" />
        <Button type="submit" variant="primary" className="flex-1" disabled={age === null}>Continue</Button>
        <Button type="button" onClick={() => setSetting('aiChat', false)}>Not now</Button>
      </form>
    </section>
  )
}

/** Asked once, before anything is sent. "Turn on" in Options brings it back. */
function Consent() {
  return (
    <section aria-label="AI chat" className="mt-3 rounded-2xl border border-zinc-700 bg-zinc-900 p-4">
      <h2 className="font-semibold">Turn on AI chat?</h2>
      <p className="mt-1 text-sm text-zinc-300">SHEA can hold a real conversation using an AI model run by Cloudflare. Each time you send a message, this goes with it:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">{SENT_WITH_CHAT.map((x) => <li key={x}>{x}</li>)}</ul>
      <p className="mt-2 text-sm text-zinc-300">{NEVER_SENT} Cloudflare says it doesn't train AI on it. For ages 18 and up. You can turn it off any time.</p>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => setSetting('aiChat', true)}>Turn on AI chat</Button>
        <Button onClick={() => setSetting('aiChat', false)}>Keep it off</Button>
      </div>
    </section>
  )
}
