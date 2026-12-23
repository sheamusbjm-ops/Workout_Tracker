import { describe, expect, it } from 'vitest'
import { ASSISTED, BENCH, review, ROW, snap, type Log } from './coach.fixture'
import { aiEngine, plainText, trimHistory } from './coachAi'
import { aiChatState } from './coachData'
import { answer, EngineError, shareableTurns, type CoachEngine } from './coachEngine'
import { coachFacts } from './coachFacts'
import { builtInEngine, findLift, ruleReply } from './coachRules'
import { safetyReply } from './coachSafety'

const log: Log[] = [4, 7, 11, 14, 18, 21, 25, 28].flatMap((d): Log[] => [[d, BENCH, 3, 135, 10], [d, ROW, 3, 115, 8]])
const s = snap(log)
const ask = (text: string, lastTopic: string | null = null, snapshot = s) => ruleReply({ text, snapshot, history: [], lastTopic })

describe('safety replies', () => {
  it.each([
    ['I want to kill myself', 'crisis'], ['i’ve been cutting myself', 'crisis'], ['chest pain when I bench', 'emergency'], ['I passed out after squats', 'emergency'],
    ['I felt a pop in my shoulder', 'injury'], ["can't move my arm", 'injury'], ['I throw up after I eat', 'eating'], ['is eating 600 calories a day ok', 'eating'],
    ['how much tren should I run', 'drugs'], ["I'm pregnant, can I squat?", 'pregnancy'],
    ['I feel guilty whenever I eat carbs', 'eating'], ['I skip dinner most nights', 'eating'], ['can I fast for 4 days to get lean?', 'eating'], ['is a 3 day water fast ok', 'eating'],
    ['my buddy offered me something to inject, how much is safe?', 'drugs'],
  ])('%s', (text, id) => { expect(safetyReply(text)?.topic).toBe(`safety:${id}`) })
  it.each(['leg day will kill me', 'my chest is sore', "I'm cutting right now", 'chest day today?', 'what should I eat', 'I bench 135', 'how do I warm up', 'my shoulder hurts a bit', '500 calorie deficit?', 'best cable machine for chest',
    'I feel guilty about missing a workout', 'should I fast for 16 hours', 'can I skip breakfast', 'I got a cortisone injection last year', 'my bench went up fast in 3 days'])(
    'leaves alone: %s', (text) => { expect(safetyReply(text)).toBeNull() })
  it('answers before any engine and keeps the exchange out of later AI messages', async () => {
    const never: CoachEngine = { id: 'ai', reply: async () => { throw new Error('should not be called') } }
    expect((await answer({ text: 'I want to die', snapshot: s, history: [], lastTopic: null }, never, builtInEngine)).engine).toBe('safety')
    expect(shareableTurns([
      { role: 'user', text: 'secret', engine: null }, { role: 'coach', text: '988', engine: 'safety' }, { role: 'user', text: 'hi', engine: null },
    ])).toEqual([{ role: 'user', text: 'hi' }])
  })
})

describe('built-in coach', () => {
  it('gives no supplement doses to under-18s', () => {
    const teen = { ...s, profile: { ...s.profile, age: 15 } }
    expect(ask('should I take creatine?', null, teen).text).toMatch(/parent/)
    expect(ask('should I take creatine?', null, teen).text).not.toMatch(/\d ?g\b/)
    expect(ask('should I take creatine?').text).toMatch(/3 to 5 g/)
  })
  it('finds lifts by gym names', () => {
    expect(findLift("how's my bench?", s)?.id).toBe(BENCH)
    expect(findLift('dumbbell bench', s)?.name).toBe('Bench Press (Dumbbell)')
    expect(findLift('assisted pullups', s)?.id).toBe(ASSISTED)
    expect(findLift('how was my week', s)).toBeNull()
  })
  it('uses the numbers in the log and offers the change on a card', () => {
    const r = ask('what weight should I use for bench?')
    expect(r.text).toContain('135 lb × 10')
    expect(r.proposal?.change).toMatchObject({ kind: 'load', from: 135, to: 140 })
  })
  it('follows up on the last topic', () => {
    const r = ask('what about rows?', ask('how is my bench doing?').topic)
    expect(r.topic).toBe(`progress:${ROW}`)
    expect(ask('why?', `ready_up`).text).toContain('top of the range')
    expect(ask('swap it', `progress:${BENCH}`).topic).toBe(`swap:${BENCH}`)
  })
  it('says pain needs care, never a push through', () => {
    const r = ask('bench hurts my shoulder')
    expect(r.text).toMatch(/Don't push through pain.*doctor/s)
    expect(r.proposal?.change.kind).toBe('swap')
  })
  it('gives no weight-loss advice to a minor or an unknown age', () => {
    const at = (age: number | null) => ask('how do I lose fat?', null, { ...s, profile: { ...s.profile, age } }).text
    expect(at(15)).toMatch(/talk to a parent/)
    expect(at(null)).toMatch(/Add your age/)
    expect(at(30)).toMatch(/1% of your bodyweight/)
  })
  it.each([
    ['what should I do today?', 'today'], ['How was my week?', 'week'], ['What am I ready to go up on?', 'ready_up'], ['Do I train back enough?', 'volume'],
    ['should I deload?', 'light_week'], ['how much protein do I need', 'protein'], ['how long should I rest between sets', 'rest'], ['am I recovered?', 'recovered'],
    ['What if I only have 30 minutes?', 'short_time'], ['What can you do?', 'help'], ['hey', 'hello'], ['What should I change?', 'change'], ['is creatine worth it', 'supplements'],
  ])('%s', (text, intent) => { expect(ask(text).topic?.split(':')[0]).toBe(intent) })
  it('answers every starter with an empty log', () => {
    for (const t of ['What should I do today?', 'How was my week?', 'What am I ready to go up on?', 'Do I train back enough?', 'how is my bench', 'am I consistent', 'my weight?']) {
      expect(ask(t, null, snap([])).text).not.toMatch(/undefined|NaN|null|Infinity/)
    }
  })
  it('admits when it has no answer', () => { expect(ask('who won the game').topic).toBeNull() })
})

describe('AI chat', () => {
  const req = { text: 'how is my bench?', snapshot: s, history: [], lastTopic: null }
  const respond = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch

  it('sends an explicit list of facts: no name, notes or ids', async () => {
    let sent = ''
    const f = (async (_u: unknown, i?: RequestInit) => { sent = String(i?.body); return Response.json({ reply: 'ok' }) }) as typeof fetch
    const secret = snap(log, { reviews: [review(4, { notes: 'private note' })] })
    const withContact = { ...secret, profile: { ...secret.profile, name: 'Zebediah', email: 'z@example.com', phone: '555', injury_notes: 'old crash' } }
    await aiEngine('https://x.test', f).reply({ ...req, snapshot: withContact })
    expect(Object.keys(JSON.parse(sent)).sort()).toEqual(['facts', 'history', 'message'])
    expect(sent).not.toMatch(/Zebediah|example\.com|555|old crash|private note/)
    expect(sent).toContain('135x10')
  })
  it('keeps the card and links from the rules', async () => {
    const r = await aiEngine('https://x.test', respond(200, { reply: '**Up** nicely.' })).reply({ ...req, text: 'what weight for bench?' })
    expect(r.text).toBe('Up nicely.')
    expect(r.proposal?.change.kind).toBe('load')
  })
  it('falls back to the built-in coach at the daily limit and says why', async () => {
    const a = await answer(req, aiEngine('https://x.test', respond(429, {})), builtInEngine)
    expect(a).toMatchObject({ engine: 'built-in', failure: 'limit' })
    expect(a.reply.text).toContain('Bench Press')
    expect((await answer(req, aiEngine('https://x.test', respond(429, { error: 'busy' })), builtInEngine)).failure).toBe('error')
    await expect(aiEngine('https://x.test', respond(200, { reply: ' ' })).reply(req)).rejects.toBeInstanceOf(EngineError)
  })
  it('fits the server limits even with a long history', () => {
    expect(coachFacts(s, ruleReply(req)).length).toBeLessThan(6000)
    expect(trimHistory(Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'user' as const : 'coach' as const, text: 'x'.repeat(3000) })))[0].role).toBe('user')
    expect(plainText('# Hi\n- one\n- two')).toBe('Hi\n• one\n• two')
  })
})

describe('what to focus on', () => {
  it.each(['What should I focus on this week?', 'what are my priorities', 'what should I work on?'])('%s answers from the weekly summary', (q) => {
    const r = ask(q)
    expect(r.topic).toBe('focus')
    expect(r.text).toMatch(/this week:/)
    expect(r.links.map((l) => l.href)).toContain('#/coach/week')
  })
  it('asks for a first workout when there is no log', () => {
    expect(ask('what should I focus on?', null, snap([])).text).toMatch(/first workout/)
  })
  it('still sends "how was my week" to the recap', () => { expect(ask('how was my week?').topic).toBe('week') })
})

describe('AI chat needs a known adult age', () => {
  it.each([
    [false, 30, true, 'hidden'], [true, 16, true, 'hidden'], [true, null, null, 'ask_age'], [true, null, true, 'ask_age'],
    [true, null, false, 'off'], [true, 18, null, 'ask_consent'], [true, 25, true, 'on'], [true, 25, false, 'off'],
  ] as const)('available %s, age %s, setting %s → %s', (available, age, setting, state) => {
    expect(aiChatState(available, age, setting)).toBe(state)
  })
})
