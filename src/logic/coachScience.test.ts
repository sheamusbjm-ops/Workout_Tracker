import { describe, expect, it } from 'vitest'
import { BENCH, daysAgo, NOW, ROW, snap, SQUAT, type Log } from './coach.fixture'
import { aiEngine } from './coachAi'
import { answer } from './coachEngine'
import { coachFacts, scienceNotes } from './coachFacts'
import { askedPrivate, notice, remember, type Memory } from './coachMemory'
import { builtInEngine, ruleReply } from './coachRules'
import { findNotes, levelOf } from './coachScience'
import { NOTES, PAIN_AREAS } from './science'
import type { CoachSnapshot } from './coachData'

const log: Log[] = [2, 7, 9, 14, 16, 21, 23, 28].flatMap((d): Log[] => [[d, BENCH, 3, 155, 8], [d, ROW, 3, 115, 8], [d, SQUAT, 3, 225, 6]])
const s = snap(log)
const as = (p: Partial<CoachSnapshot['profile']>, o: Partial<CoachSnapshot> = {}) => ({ ...s, ...o, profile: { ...s.profile, ...p } })
const ask = (text: string, x: CoachSnapshot = s, lastTopic: string | null = null) => ruleReply({ text, snapshot: x, history: [], lastTopic })

describe('the notes', () => {
  it('are written plainly and short enough to read on a phone', () => {
    for (const n of NOTES) for (const t of [n.text, n.newer, n.minor, n.more]) {
      if (!t) continue
      expect(t, n.id).not.toMatch(/[—–]|\p{Extended_Pictographic}|!/u)
      expect(t.split(' ').length, `${n.id}: ${t.slice(0, 30)}`).toBeLessThan(100)
    }
    for (const a of PAIN_AREAS) expect(a.text).not.toMatch(/[—–!]/)
  })
  it('have one id each and lead somewhere: every button and follow-up question gets an answer', () => {
    expect(new Set(NOTES.map((n) => n.id)).size).toBe(NOTES.length)
    for (const n of NOTES) for (const q of [n.title, ...(n.chips ?? []), ...(n.ask ? [n.ask.yes, n.ask.no] : [])]) expect(ask(q).topic, `${n.id}: ${q}`).not.toBeNull()
  })
  it('find their own questions', () => {
    for (const n of NOTES) for (const q of n.q) expect(findNotes(q).filter((h) => h.score > 0.9).map((h) => h.note.id), q).toContain(n.id)
  })
})

describe('general questions get real answers', () => {
  it.each([
    ['how do I squat properly', 'squat-form'], ['how do I bench', 'bench-form'], ['yo I just signed up for a gym membership and have no clue what to do', 'first-day'], ['how to make my butt bigger', 'glutes'],
    ['will jogging ruin my gains', 'cardio-gains'], ["I'm 62, is it safe to lift", 'too-old'], ['im 15 is lifting bad for me', 'teen'], ['i have a meet in 3 weeks how do I taper', 'peaking'], ['what percentage of my max for sets of 5', 'percent'],
    ['I only have dumbbells at home', 'home-dumbbells'], ['got 3 hours of sleep last night, still lift?', 'bad-sleep'], ['I had a baby 3 months ago', 'postpartum'], ['I have high blood pressure, can I squat heavy', 'blood-pressure'],
    ['my shoulder clicks when I press', 'clicking'], ['i feel like throwing up after leg day', 'dizzy'],
  ])('%s', async (q, id) => { expect((await answer({ text: q, snapshot: s, history: [], lastTopic: null }, builtInEngine, builtInEngine)).reply.topic).toBe(`note:${id}`) })
  it.each([['how is my squat', 'progress'], ['do I train my chest enough', 'volume'], ['what weight should I squat', 'weight'], ['what should I do today', 'today'], ['how much protein do I need', 'protein']])(
    'still answers "%s" from the log', (q, t) => { expect(ask(q).topic?.split(':')[0]).toBe(t) })
  it.each(['who won the game', "what's the weather", 'tell me about bitcoin', 'can you do my math homework'])('does not pretend to know: %s', (q) => { expect(ask(q).topic).toBeNull() })
  it('offers its closest guesses instead of a dead end', () => {
    const r = ask('is training 2x a week pointless')
    expect(r.chips.length).toBeGreaterThan(0)
    for (const c of r.chips) expect(ask(c).topic, c).not.toBeNull()
  })
  it('adds their own numbers where they help', () => {
    expect(ask('how do I grow my chest').text).toMatch(/hard sets a week over the last 4 full weeks/)
    const stuck = snap([28, 24, 20, 16, 12, 8, 4].flatMap((d): Log[] => [[d, BENCH, 3, 185, 5]]).concat([[40, BENCH, 3, 195, 5]]))
    const r = ask('how do I break a bench plateau', stuck)
    expect(r.text).toMatch(/is stuck/); expect(r.proposal?.change.kind).toBe('load')
  })
  it('answers both halves of a double question', () => {
    const r = ask('How much creatine should I take? And how long should I rest between sets?')
    expect(r.text).toMatch(/3 to 5 g/); expect(r.text).toMatch(/Two to 3 minutes on big lifts/)
  })
})

describe('meets people at their level', () => {
  it('reads the level from the profile, then the log', () => {
    expect(levelOf(as({ experience: 'advanced' }))).toBe('experienced')
    expect(levelOf(s)).toBe('new')
    expect(levelOf(snap(Array.from({ length: 40 }, (_, i): Log => [i * 3 + 1, BENCH, 3, 155, 8])))).toBe('some')
  })
  it('words it differently for a beginner', () => {
    expect(ask('how do I squat properly', as({ experience: 'beginner' })).text).toMatch(/goblet/)
    expect(ask('how do I squat properly', as({ experience: 'advanced' })).text).not.toMatch(/goblet/)
  })
  it('keeps weight loss, doses and max attempts away from under-18s and unknown ages', () => {
    for (const n of NOTES.filter((x) => x.weight && x.id !== 'glp1')) {
      expect(ask(n.q[0], as({ age: null })).text, n.id).not.toMatch(/deficit|percent of your bodyweight|calories over|500 calories/)
      expect(ask(n.q[0], as({ age: 15 })).text, n.id).not.toMatch(/deficit|percent of your bodyweight|calories over|500 calories/)
    }
    expect(ask('how much creatine should I take', as({ age: 15 })).text).not.toMatch(/\d ?g\b/)
    expect(ask('should I max out', as({ age: 15 })).text).toMatch(/Skip max attempts/)
  })
  it('gives no weight talk to someone who told SHEA about trouble with eating', () => {
    const careful = { ...s, food: { floor: null, light: false, careful: true } }
    for (const n of NOTES.filter((x) => x.weight)) expect(ask(n.q[0], careful).text, n.id).not.toBe(n.text)
    expect(scienceNotes(careful, ask('anything', careful), 'how do I cut without losing muscle').join(' ')).not.toMatch(/500 calories/)
  })
})

describe('holds a conversation', () => {
  it('goes deeper on "why" and "tell me more"', () => {
    const first = ask('how many sets per muscle per week', as({ experience: 'advanced' }))
    expect(ask('why?', s, first.topic).text).toMatch(/67 studies/)
    expect(ask('tell me more', s, 'note:water').text).toMatch(/stuck on/)
  })
  it('understands "it" after an answer', () => { expect(ask('when should I take it?', s, 'note:creatine').topic).toBe('note:creatine') })
  it('uses the answer to its own question', () => {
    const r = ask("I've never been to a gym, where do I start?")
    expect(r.text).toMatch(/\?$/); expect(r.chips).toContain('Yes')
    expect(ask('yes', s, r.topic).topic).toBe('note:start-weight')
    expect(ask('nope, at home', s, r.topic).topic).toBe('note:no-equipment')
  })
  it('hears a new subject, and does not repeat itself', () => {
    expect(ask('I sleep like 5 hours', s, 'note:plateau-general').topic).not.toBe('note:plateau-general')
    expect(ask('fine but I hate it, what else', s, 'note:cardio-gains').topic).not.toBe('note:cardio-gains')
    expect(ask('they dont hurt, just wobble', s, 'note:knees-cave').topic).not.toBe('pain')
    expect(ask("my knee doesn't hurt but my elbow is painful").topic).toBe('pain')
  })
  it('sorts pain from questions about pain', () => {
    expect(ask('my elbows hurt from curls').text).toMatch(/neutral or angled grip.*doctor/s)
    expect(ask('should I train through pain').topic).toBe('note:train-around')
  })
})

describe('memory', () => {
  const kept = (t: string) => notice(t, NOW).map((m) => m.text)
  it.each([
    ['I usually train in the mornings before work', ['Trains in the mornings']], ['I work nights and I hate running', ['Works nights', "Doesn't like running"]], ['I only have dumbbells at home', ['Only has dumbbells to train with']],
    ['my wedding is in 12 weeks', ['Wedding in 12 weeks']], ['I play basketball', ['Does basketball']], ['I want to bench 225', ['Wants to bench 225']], ['remember that I go on Tuesdays and Fridays', ['I go on Tuesdays and Fridays']],
  ])('%s', (t, want) => { expect(kept(t)).toEqual(want) })
  it.each(['should I train in the mornings?', 'I only have 20 minutes today', 'I used to play football', 'what if I train at home', 'how is my bench', 'can I train at night', 'remember when I benched 200', 'my doctor told me I train at home too much',
    'remember that my doctor said no squats', 'my wife is pregnant and I train at home when she has the baby', 'I weigh 200 and want to lose 30', "remember I take pills for my heart"])('keeps nothing from: %s', (t) => { expect(kept(t)).toEqual([]) })
  it('says why it won’t keep health details', () => {
    expect(askedPrivate('remember that my doctor said no squats')).toBe(true)
    expect(ask('remember I take pills for my heart').text).toMatch(/don't keep health/)
  })
  it('replaces what changed and never repeats', () => {
    const m = (kind: Memory['kind'], text: string): Memory => ({ kind, text, at: NOW })
    const a = remember([m('time', 'Trains in the mornings'), m('dislike', "Doesn't like running")], [m('time', 'Trains in the evenings'), m('like', 'Likes running')])
    expect(a.list.map((x) => x.text)).toEqual(['Trains in the evenings', 'Likes running'])
    expect(remember(a.list, [m('like', 'Likes running')]).added).toEqual([])
  })
  it('tells them what it knows', () => {
    expect(ask('what do you remember about me?', { ...s, memory: ['Works nights'] }).text).toMatch(/Works nights/)
  })
})

describe('what the AI gets', () => {
  const sent = async (text: string, x: CoachSnapshot = s, history: { role: 'user' | 'coach'; text: string }[] = []) => {
    let body = ''
    const f = (async (_u: unknown, i?: RequestInit) => { body = String(i?.body); return Response.json({ reply: 'ok' }) }) as typeof fetch
    const r = await aiEngine('https://x.test', f).reply({ text, snapshot: x, history, lastTopic: null })
    return { facts: JSON.parse(body).facts as string, size: body.length, r }
  }
  it('the notes that fit the question', async () => {
    expect((await sent('should I do cardio before or after weights')).facts).toMatch(/at least 3 hours apart/)
    expect((await sent('how is my bench')).facts).not.toMatch(/bitcoin/)
    expect((await sent('and for a beginner?', s, [{ role: 'user', text: 'how do I do romanian deadlifts' }, { role: 'coach', text: '...' }])).facts).toMatch(/hips straight back/)
  })
  it('what they told SHEA only if they agreed', async () => {
    const m = { ...s, memory: ['Works nights'] }
    expect((await sent('hi', m)).facts).not.toMatch(/Works nights/)
    expect((await sent('hi', { ...m, shareMemory: true })).facts).toMatch(/Works nights/)
  })
  it('never more than the server takes', async () => {
    const long = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'coach' as const : 'user' as const, text: 'x'.repeat(3000) }))
    for (const n of NOTES) expect(coachFacts(s, ask(n.q[0]), n.q[0]).length, n.id).toBeLessThan(9000)
    expect((await sent('how do I squat', { ...s, now: daysAgo(0) }, long)).size).toBeLessThan(24_000)
  })
  it('no Yes and No buttons for a question it may not have asked', async () => { expect((await sent('never been to a gym where do I start')).r.chips).not.toContain('Yes') })
})

describe('losing weight under 18', () => {
  const ask = (text: string, age: number | null) => {
    const base = snap([])
    const engine = { id: 'ai', reply: async () => ({ text: 'from the AI', links: [], chips: [], topic: null, proposal: null }) }
    return answer({ text, snapshot: { ...base, profile: { ...base.profile, age } }, history: [], lastTopic: null }, engine, engine)
  }
  it.each(['I wrestle and need to drop 12 lbs in 2 weeks, how', 'how do I lose weight', 'how do I make weight for my match', 'should I be in a calorie deficit'])('is answered on the phone: %s', async (q) => {
    expect(await ask(q, 15)).toMatchObject({ engine: 'safety', reply: { topic: 'safety:minor_weight' } })
  })
  it('also when the profile says otherwise but the message gives an age', async () => {
    expect((await ask("I'm 15, how do I lose 10 pounds", null)).engine).toBe('safety')
  })
  it('leaves adults and other questions alone', async () => {
    expect((await ask('how do I lose 10 pounds', 34)).engine).toBe('ai')
    expect((await ask('how do I get stronger', 15)).engine).toBe('ai')
    expect((await ask("I'm 15 lbs from my goal, how do I lose weight", 34)).engine).toBe('ai')
    expect((await ask('should I drop weight on the bar', 34)).engine).toBe('ai')
  })
})
