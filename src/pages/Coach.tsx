import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChangeCard } from '../components/ChangeCard'
import { HealthNote } from '../components/HealthNote'
import { CoachAvatar } from '../components/CoachAvatar'
import { ActionLink, Eyebrow, Hero } from '../components/kit'
import { useRestTimer } from '../components/RestTimer'
import { BackLink, Button } from '../components/ui'
import { addMessage, clearMessages, getChanges, getMessages, latestPlan, saveProposal, weekOpened } from '../db/coach'
import { loadSnapshot } from '../db/coachData'
import { getActiveProfile } from '../db/profile'
import { updateProfile } from '../db/repo'
import { forget, forgetAll, keepInMind } from '../db/coachMemory'
import { getSettings, setSetting } from '../db/settings'
import type { CoachChange, CoachMessage } from '../db/types'
import { aiEngine } from '../logic/coachAi'
import { aiChatState, chatSnapshot, lastFullWeek } from '../logic/coachData'
import { safetyReply } from '../logic/coachSafety'
import { answer, shareableTurns, type EngineFailure } from '../logic/coachEngine'
import { planWeek } from '../logic/coachPlan'
import { weekSummary } from '../logic/coachWeek'
import { NEVER_SENT, SENT_WITH_CHAT } from '../logic/coachFacts'
import { currentAge, parseAge } from '../logic/profile'
import { builtInEngine } from '../logic/coachRules'

const AI_URL = (import.meta.env.VITE_COACH_URL as string | undefined) || null
const STARTERS = ['Make me a plan', 'What should I do today?', 'How was my week?', 'Is my routine any good?']
const FAILED: Record<EngineFailure, string> = {
  offline: "You're offline, so this is the built-in coach.",
  limit: "AI chat has hit today's free limit, so this is the built-in coach.",
  error: "AI chat didn't answer, so this is the built-in coach.",
}

/** `startInOptions`: opened from Settings, which links straight to them. */
export function Coach({ startInOptions = false }: { startInOptions?: boolean }) {
  const resting = useRestTimer().state !== null
  const [now] = useState(() => Date.now())
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [notice, setNotice] = useState('')
  const [options, setOptions] = useState(startInOptions)
  const stayUp = useRef(startInOptions)
  const end = useRef<HTMLDivElement>(null)

  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const [messages, changes, opened] = await Promise.all([
      getMessages(profile.id), getChanges(profile.id), weekOpened(profile.id, lastFullWeek(now)),
    ])
    const { aiChat, coachMemory, aiMemory } = await getSettings()
    return { profile, messages, changes: new Map(changes.map((c) => [c.id, c])), plan: latestPlan(changes), opened, aiChat, coachMemory, aiMemory }
  }, [now])
  const count = data?.messages.length ?? 0
  useEffect(() => {
    if (count === 0) return
    // The options are above the chat, so don't open on its last message.
    if (stayUp.current) { stayUp.current = false; window.scrollTo(0, 0); return }
    end.current?.scrollIntoView({ block: 'end' })
  }, [count, thinking, notice])

  if (!data) return null
  const { profile, messages, changes, plan, opened, aiChat, coachMemory, aiMemory } = data
  const running = plan !== null && now < plan.until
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
      const noted = safetyReply(message) ? [] : await keepInMind(message)
      const loaded = await loadSnapshot()
      // Turned off meanwhile, say in another tab: nothing may leave the phone.
      if (!loaded || !(await getSettings()).showCoach) return
      const { reply, engine, failure } = await answer({
        // The built-in coach's replies can be sent later as chat history, so it gets the same limited view.
        text: message, snapshot: chatSnapshot(loaded.snapshot), history: shareableTurns(messages),
        lastTopic: messages.findLast((m) => m.role === 'coach')?.topic ?? null,
      }, aiOn ? aiEngine(AI_URL!) : builtInEngine, builtInEngine)
      const changeId = reply.proposal ? await saveProposal(profile.id, reply.proposal, 'chat', null) : null
      await addMessage({
        profile_id: profile.id, role: 'coach', text: reply.text, links: reply.links, chips: reply.chips,
        topic: reply.topic, change_id: changeId, engine, ...(noted.length > 0 ? { noted } : {}),
      })
      if (failure) setNotice(FAILED[failure])
    } catch {
      setText(message)
      setNotice("Something went wrong and I couldn't answer. Your message is back in the box, so try sending it again.")
    } finally { setThinking(false) }
  }

  return (
    <main className="mx-auto max-w-xl px-4 pt-safe pb-44">
      <header className="sticky top-0 z-10 -mx-4 flex items-center gap-3 bg-ink/95 px-4 py-3 backdrop-blur">
        <CoachAvatar size={44} />
        <div className="flex-1">
          <h1 className="font-title text-2xl font-bold leading-tight tracking-tight">SHEA</h1>
          <p className="text-sm text-dim">{aiOn ? 'AI chat is on' : 'Answers from your log'}</p>
        </div>
        <button type="button" aria-expanded={options} onClick={() => { setOptions(!options); if (!options) window.scrollTo({ top: 0 }) }} className="min-h-11 px-2 text-sm text-soft">
          {options ? 'Close' : 'Options'}
        </button>
      </header>

      {options && startInOptions && <BackLink href="#/settings">Settings</BackLink>}
      {options && (
        <section className="mb-4 space-y-3 rounded-2xl bg-raised p-4 text-sm">
          {aiOffered && (
            <div className="flex items-center gap-3">
              <p className="flex-1"><span className="block font-medium">AI chat</span>
                <span className="text-dim">{aiOn ? 'Messages and training facts go to our AI service.' : 'Off. Nothing leaves this phone.'}</span></p>
              <Button onClick={() => setSetting('aiChat', aiOn ? false : null)}>{aiOn ? 'Turn off' : 'Turn on'}</Button>
            </div>
          )}
          <div>
            <h2 className="font-medium">What I remember</h2>
            {coachMemory.length === 0
              ? <p className="mt-1 text-dim">Nothing yet. Tell me when you train or what you like, and I'll keep it in mind. Health details are never saved here.</p>
              : (
                <ul className="mt-1 divide-y divide-line">
                  {coachMemory.map((m) => (
                    <li key={m.text} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 break-words text-soft">{m.text}</span>
                      <button type="button" aria-label={`Forget: ${m.text}`} className="min-h-11 px-2 text-dim" onClick={() => forget(m.text)}>Forget</button>
                    </li>
                  ))}
                </ul>
              )}
            {coachMemory.length > 1 && <Button className="mt-2 w-full" onClick={() => { if (confirm('Forget everything on this list?')) void forgetAll() }}>Forget all</Button>}
            {aiOn && aiMemory !== null && (
              <div className="mt-3 flex items-center gap-3">
                <p className="flex-1 text-dim">{aiMemory ? 'AI chat can see this list.' : 'AI chat can’t see this list.'}</p>
                <Button onClick={() => setSetting('aiMemory', !aiMemory)}>{aiMemory ? 'Stop sharing' : 'Share it'}</Button>
              </div>
            )}
          </div>
          <Button className="w-full" disabled={count === 0}
            onClick={async () => { if (confirm('Clear this conversation? Your routine and logs stay.')) { await clearMessages(profile.id); setOptions(false) } }}>
            Clear conversation
          </Button>
          <HealthNote />
          <a href="#/privacy" className="block text-xs text-dim underline underline-offset-2">Privacy and safety</a>
        </section>
      )}

      <WeekCard now={now} opened={opened} planned={running}>
        <a href="#/coach/plan" className="mt-3 mb-2 flex min-h-16 items-center gap-3 rounded-2xl bg-raised px-4 py-3 active:bg-control">
          <span className="flex-1">
            <span className="block font-semibold">{running ? `Your plan: week ${planWeek(plan, now)} of ${plan.weeks}` : 'Your plan'}</span>
            <span className="block text-sm text-dim">{running ? 'This week, your next weights and why' : 'Get a plan for the next few weeks'}</span>
          </span>
          <span className="text-dim" aria-hidden>›</span>
        </a>
      </WeekCard>
      {ai === 'ask_age' && <AgeFirst profileId={profile.id} />}
      {ai === 'ask_consent' && <Consent />}

      <ol className="mt-5 space-y-4" aria-live="polite">
        {count === 0 && (
          <li className="flex justify-center"><CoachAvatar size={280} view="full" /></li>
        )}
        {count === 0 && (
          <li><CoachBubble text="I'm SHEA, your coach. I've been through your log like game film. Ask me anything about your training, or pick one of these." /></li>
        )}
        {messages.map((m) => <Message key={m.id} m={m} change={m.change_id !== null ? changes.get(m.change_id) : undefined} now={now} showEngine={AI_URL !== null} />)}
        {thinking && (
          <li className="flex items-end gap-2" aria-label="SHEA is writing">
            <CoachAvatar size={28} />
            <span className="flex gap-1 rounded-2xl bg-raised px-4 py-4">
              {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-dim/50 motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />)}
            </span>
          </li>
        )}
      </ol>

      {!thinking && (count === 0 || (last?.role === 'coach' && last.chips.length > 0)) && (
        <div className="mt-3 flex flex-wrap gap-2 pl-9">
          {(count === 0 ? STARTERS : last!.chips).map((c) => (
            <button key={c} type="button" onClick={() => send(c)}
              className="min-h-11 rounded-full border border-line px-4 text-left text-sm text-soft active:bg-control">{c}</button>
          ))}
        </div>
      )}
      {aiOn && aiMemory === null && coachMemory.length > 0 && <ShareMemory first={coachMemory[0].text} />}
      {notice && <p role="status" className="mt-3 pl-9 text-sm text-dim">{notice}</p>}
      <div ref={end} className="scroll-mb-44" />

      <form onSubmit={(e) => { e.preventDefault(); void send(text) }}
        className="fixed inset-x-0 z-10 border-t border-line bg-ink/95 backdrop-blur" style={{ bottom: `calc(${resting ? '9.5rem' : '4rem'} + env(safe-area-inset-bottom))` }}>
        <div className="mx-auto flex max-w-xl items-end gap-2 px-4 py-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} aria-label="Message SHEA" placeholder="Message SHEA"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text) } }}
            className="field-sizing-content max-h-32 min-h-12 flex-1 resize-none rounded-2xl bg-raised px-4 py-3 text-base outline-none placeholder:text-dim focus:ring-2 focus:ring-dim" />
          <button type="submit" aria-label="Send" disabled={!text.trim() || thinking}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-40">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          </button>
        </div>
      </form>
    </main>
  )
}

/** Last week, with the plan row under it. A new user without a plan gets one card about making it, not two. */
function WeekCard({ now, opened, planned, children }: { now: number; opened: boolean; planned: boolean; children: ReactNode }) {
  const data = useLiveQuery(async () => {
    const loaded = await loadSnapshot(now)
    return loaded && { week: weekSummary(loaded.snapshot, lastFullWeek(now)), logged: loaded.snapshot.workouts.length > 0 }
  }, [now])
  // Holds the card's place, so nothing below moves under a thumb when it arrives.
  if (data === undefined) return <div className="h-80" aria-hidden />
  if (!data) return null
  const { week, logged } = data
  // Nothing to review before the first workout, so the card points at what comes first.
  if (!logged) {
    return (
      <>
        <Hero>
          <Eyebrow>{planned ? 'First workout' : 'Start here'}</Eyebrow>
          <h2 className="mt-1.5 text-3xl font-bold leading-tight tracking-tight">{planned ? 'Your plan is ready.' : "Let's build your plan."}</h2>
          <p className="mt-2 text-dim">{planned ? 'Log your first workout and I can review your week.' : 'Pick a goal and your days. I handle the rest.'}</p>
          <ActionLink href={planned ? '#/' : '#/coach/plan'} className="mt-4">{planned ? 'Go to Train' : 'Make a plan'}</ActionLink>
        </Hero>
        {planned && children}
      </>
    )
  }
  const point = week.sections.filter((s) => s.id === 'strength' || s.id === 'training').flatMap((s) => s.points)[0]
  return (
    <>
      <Hero>
        <Eyebrow>Last week</Eyebrow>
        <h2 className="mt-1.5 text-3xl font-bold leading-tight tracking-tight">{week.headline}</h2>
        <p className="mt-2 text-dim">{point?.text ?? 'Weeks off happen. Your next workout is ready when you are.'}</p>
        {opened || week.stats.workouts === 0
          ? <a href="#/coach/week" className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-control font-semibold active:bg-line">{opened ? 'Read it again' : 'Read the review'}</a>
          : <ActionLink href="#/coach/week" className="mt-4">Read the review</ActionLink>}
      </Hero>
      {children}
    </>
  )
}

function Message({ m, change, now, showEngine }: { m: CoachMessage; change: CoachChange | undefined; now: number; showEngine: boolean }) {
  if (m.role === 'user') {
    return <li className="flex justify-end"><p className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-soft px-4 py-2.5 text-ink">{m.text}</p></li>
  }
  const source = m.engine === 'ai' ? 'AI. It can make mistakes.' : showEngine && m.engine === 'built-in' ? 'Built-in coach' : null
  return (
    <li className="space-y-2">
      <CoachBubble text={m.text} />
      <div className="space-y-2 pl-9 empty:hidden">
        {source && <p className="text-xs text-dim">{source}</p>}
        {m.noted?.map((x) => <p key={x} className="text-xs text-dim">I'll remember: {x}</p>)}
        {m.links.map((l) => (l.href.startsWith('http')
          ? <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="block min-h-9 py-1 text-sm text-dim">Source: <span className="underline underline-offset-2">{l.label}</span></a>
          : <a key={l.href} href={l.href} className="block min-h-9 py-1 text-sm text-soft">{l.label} ›</a>))}
        {change && <ChangeCard change={change} now={now} />}
      </div>
    </li>
  )
}

function CoachBubble({ text }: { text: string }) {
  return (
    <div className="flex items-end gap-2">
      <CoachAvatar size={28} />
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-raised px-4 py-2.5 text-soft">{text}</p>
    </div>
  )
}

/** AI chat is for ages 18 and up, so the age comes first. The built-in coach answers either way. */
function AgeFirst({ profileId }: { profileId: number }) {
  const [text, setText] = useState('')
  const age = parseAge(text)
  return (
    <section aria-label="AI chat" className="mt-3 rounded-2xl border border-line bg-raised p-4">
      <h2 className="font-semibold">Want AI chat?</h2>
      <p className="mt-1 text-sm text-soft">AI chat is for ages 18 and up, so I need your age first. It stays on this phone. You can keep using me without it.</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (age !== null) await updateProfile(profileId, { age, age_at: Date.now() }) }}>
        <input value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" aria-label="Your age" placeholder="Your age"
          className="min-h-12 w-24 min-w-24 flex-1 rounded-xl bg-control px-3 text-soft placeholder:text-dim" />
        <Button type="submit" variant="primary" className="flex-1" disabled={age === null}>Continue</Button>
        <Button type="button" className="flex-1 whitespace-nowrap" onClick={() => setSetting('aiChat', false)}>Not now</Button>
      </form>
    </section>
  )
}

/** Asked once there is something on the list. It isn't sent until they agree, and turning on AI chat isn't agreeing. */
function ShareMemory({ first }: { first: string }) {
  return (
    <section aria-label="Memory" className="mt-3 rounded-2xl border border-line bg-raised p-4">
      <h2 className="font-semibold">Can AI chat use what I remember?</h2>
      <p className="mt-1 text-sm text-soft">I keep a short list of what you tell me about your training, like "{first}". It's saved on this phone. If you agree, it goes along with your messages so my answers fit you better. You can see it, delete from it or stop sharing under Options.</p>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => setSetting('aiMemory', true)}>Yes, use it</Button>
        <Button onClick={() => setSetting('aiMemory', false)}>No</Button>
      </div>
    </section>
  )
}

/** Asked once, before anything is sent. "Turn on" in Options brings it back. */
function Consent() {
  return (
    <section aria-label="AI chat" className="mt-3 rounded-2xl border border-line bg-raised p-4">
      <h2 className="font-semibold">Turn on AI chat?</h2>
      <p className="mt-1 text-sm text-soft">SHEA can hold a real conversation using an AI model run by Cloudflare. Each time you send a message, this goes with it:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-soft">{SENT_WITH_CHAT.map((x) => <li key={x}>{x}</li>)}</ul>
      <p className="mt-2 text-sm text-soft">{NEVER_SENT} Cloudflare says it doesn't train AI on it. For ages 18 and up. You can turn it off any time.</p>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => setSetting('aiChat', true)}>Turn on AI chat</Button>
        <Button onClick={() => setSetting('aiChat', false)}>Keep it off</Button>
      </div>
    </section>
  )
}
