import { describe, expect, it } from 'vitest'
import { BENCH, review, ROW, snap, SQUAT, type Log } from './coach.fixture'
import { aiEngine } from './coachAi'
import { answer } from './coachEngine'
import { TERMS } from './coachKnowledge'
import { builtInEngine, ruleReply } from './coachRules'

const log: Log[] = [2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 28].flatMap((d): Log[] => [[d, BENCH, 3, 155, 9], [d, ROW, 3, 115, 8], [d, SQUAT, 3, 225, 6]])
const s = snap(log)
const aged = (age: number | null) => ({ ...s, profile: { ...s.profile, age } })
const ask = (text: string, x = s) => ruleReply({ text, snapshot: x, history: [], lastTopic: null })
const say = async (text: string, turn = 0, x = s) => (await answer({ text, snapshot: x, history: Array.from({ length: turn * 2 }, () => ({ role: 'user' as const, text: 'x' })), lastTopic: null }, builtInEngine, builtInEngine)).reply

describe('gym words', () => {
  it.each([
    ['what is a pump', 'pump'], ['what does natty mean', 'natty'], ['are you natty?', 'natty'], ['what does jacked mean', 'jacked'], ['what is pre', 'pre'], ['should I take pre', 'pre'], ['gains?', 'gains'],
    ['whats a dirty bulk', 'dirtybulk'], ['what is cutting', 'bulkcut'], ['what is a recomp', 'recomp'], ['rir?', 'rpe'], ['explain amrap', 'amrap'], ['what is two plates', 'plates'], ['bro split or ppl', 'brosplit'],
    ['is ego lifting bad', 'ego'], ['I skipped leg day', 'skiplegs'], ['does soreness mean gains', 'doms'], ['lose belly fat', 'spot'], ['how do I tone up', 'toning'], ['is dry scooping ok', 'dryscoop'], ['can I eat before I train', 'fuel'], ['light weight baby', 'lightweight'],
  ])('%s', (t, id) => { expect(ask(t).topic).toBe(`term:${id}`) })
  it.each([
    ['should I bulk or cut?', 'bulk_or_cut'], ['I want to get jacked', 'plan'], ['gonna get swole', 'plan'], ['am I making gains?', 'progress'], ['I just hit 225 on bench', 'brag'], ['just benched 155', 'brag'], ['roast me', 'roast'], ['tell me a joke', 'joke'],
    ['hype me up', 'motivation'], ["I'm cooked", 'light_week'], ['what is my bench max', 'my_max'], ['should I deload?', 'light_week'], ['bench is busy', 'swap'], ['how is my bench', 'progress'], ['is creatine worth it', 'supplements'], ['bench hurts', 'pain'],
    ['how do I warm up', 'warmup'], ['I only have 20 minutes', 'short_time'], ['how much protein for gains', 'protein'],
  ])('%s is not a glossary question', (t, topic) => { expect(ask(t).topic?.split(':')[0]).toBe(topic) })
  it('has a different answer under 18 where it matters', () => {
    for (const t of ['should I take pre', 'should I bulk or cut?', 'what is a deficit', 'lose belly fat', 'is dry scooping ok', 'what is cutting']) expect(ask(t, aged(15)).text, t).not.toBe(ask(t, aged(30)).text)
    expect(ask('should I bulk or cut?', aged(15)).text).not.toMatch(/extra calories|1%/)
    expect(ask('should I bulk or cut?', aged(null)).text).toMatch(/age/)
  })
  it('only celebrates what the log shows', () => {
    expect(ask('I just hit 315 on bench').text).toMatch(/log this one/)
    expect(ask('I just hit 155 on bench').text).toMatch(/There it is/)
  })
  it('sends gear talk to the safety reply, not the glossary', async () => {
    for (const t of ['thinking about hopping on gear', 'should I start juicing', 'roids?']) expect((await say(t)).topic, t).toBe('safety:drugs')
    expect((await say('what gear do I need for the gym')).topic).not.toBe('safety:drugs')
  })
  it('writes plainly', () => {
    for (const x of TERMS) for (const t of [x.text, x.minor ?? 'Ok.']) { expect(t).not.toMatch(/[—–]|\p{Extended_Pictographic}|!/u); expect(t.split(' ').length, x.id).toBeLessThan(85) }
  })
})

describe('everyday wording', () => {
  it('hears a weight that beats the log', () => {
    expect(ask('I hit 185 on bench today').text).toMatch(/heavier than any .* in your log/)
    expect(ask('I hit 135 on bench today').text).toMatch(/There it is/)
  })
  it('reads days a week as planning and a short session as today', () => {
    expect(ask('I only have 3 days a week now').topic).toBe('plan')
    expect(ask('I only have 30 minutes').topic).toBe('short_time')
  })
  it('answers not feeling like it with a push, not a schedule', () => {
    expect(ask('I dont feel like going today').topic).toBe('motivation')
    expect(ask("I don't feel like training, my knee hurts").topic).toBe('pain')
  })
})

describe('personality', () => {
  it('adds a line in front, keeps the facts, and leaves some answers plain', async () => {
    const plain = ask('how is my bench').text
    const all = await Promise.all([0, 1, 2, 3].map((n) => say('how is my bench', n)))
    for (const r of all) expect(r.text.endsWith(plain)).toBe(true)
    expect(all[0].text).not.toBe(plain)
    expect(all[3].text).toBe(plain)
  })
  it('never jokes about pain, food, weight or feeling low', async () => {
    const hurt = { ...s, reviews: [review(2, { lift_feel: { [BENCH]: 'pain' } })] }
    for (const [t, x] of [['my shoulder hurts', s], ['bench hurts', s], ['how do I lose weight', s], ['am I gaining weight', s], ['what weight for bench', hurt], ['why is my bench lighter', hurt], ['I was sick last week', s]] as const) {
      for (const n of [0, 1, 2]) expect((await say(t, n, x)).text, t).toBe(ask(t, x).text)
    }
  })
  it('keeps the lines away from the AI, which has its own voice', async () => {
    let sent = ''
    const f = (async (_u: unknown, i?: RequestInit) => { sent = String(i?.body); return Response.json({ reply: 'ok' }) }) as typeof fetch
    await aiEngine('https://x.test', f).reply({ text: 'how is my bench', snapshot: s, history: [], lastTopic: null })
    expect(sent).not.toMatch(/highlight reel|Now we're talking|like to see/)
  })
})
