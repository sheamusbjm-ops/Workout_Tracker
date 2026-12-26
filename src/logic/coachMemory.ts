// What SHEA remembers from chat: a short list of plain facts the person said about their training life.
// Read by rules on the phone. Health, food worries and anything about other people are never picked up.
export type MemoryKind = 'time' | 'length' | 'place' | 'work' | 'event' | 'sport' | 'like' | 'dislike' | 'goal' | 'asked'
export interface Memory { kind: MemoryKind; text: string; at: number }

export const MAX_MEMORIES = 20
const ONE_OF = new Set<MemoryKind>(['time', 'length', 'place', 'work', 'event'])

/** Never stored, even when asked: these belong in the profile's own fields, or nowhere. */
const PRIVATE = /\b(hurt\w*|pain\w*|injur\w*|surger\w*|doctor|diagnos\w*|disease|condition|medic\w*|pills?|depress\w*|anxi\w*|therap\w*|pregnan\w*|baby|period|eating disorder|diabet\w*|asthma|cancer|heart|blood|weigh(t|s)? (is|\d)|i weigh|calories|password|address|phone|email|@|my (wife|husband|girlfriend|boyfriend|ex|mom|dad|son|daughter|brother|sister|boss|friend)\w*)\b/i
const LIFTS = 'bench|squat|deadlift|overhead press|press|row|curl|pull ?-?ups?|push ?-?ups?|chin ?-?ups?'
const THINGS = `running|cardio|the treadmill|cycling|swimming|walking|burpees|leg day|arm day|chest day|lunges|bulgarians?|bulgarian split squats?|squats?|squatting|deadlifts?|deadlifting|bench(ing)?|bench press|pull ?ups?|dips|machines|free weights|barbells|dumbbells|cables|kettlebells|supersets|high reps|low reps|heavy weights?|group classes|training alone|crowded gyms|mornings?|early workouts`

const RULES: [MemoryKind, RegExp, (m: RegExpExecArray) => string][] = [
  ['time', /\bi (?:usually |always |mostly |normally |only |can only |like to |prefer to |have to )?(?:train|lift|work ?out|go to the gym|go) (?:in the |at |before |after |during (?:my )?)(mornings?|evenings?|afternoons?|nights?|night|noon|lunch(?: ?break)?|work|school|class|\d{1,2}(?::\d\d)? ?(?:am|pm))\b/i, (m) => `Trains ${/^(morning|evening|afternoon)/i.test(m[1]) ? `in the ${m[1].toLowerCase()}` : /^(work|school|class)$/i.test(m[1]) ? `${/before/i.test(m[0]) ? 'before' : 'after'} ${m[1].toLowerCase()}` : `at ${m[1].toLowerCase()}`}`],
  ['length', /\bi (?:usually|normally|always|only ever|typically) (?:have|get|train for)(?: about| around)? (\d{2,3}) ?min(?:ute)?s?\b|\bi (?:only |just )?(?:have|got|get)(?: about| around)? (\d{2,3}) ?min(?:ute)?s? (?:a|per|each|for each) (?:workout|session|day|time)\b/i, (m) => `Has about ${m[1] ?? m[2]} minutes per workout`],
  ['place', /\bi (?:usually |only |mostly |just )?(?:train|lift|work ?out) (?:at |in )(home|my garage|a garage gym|planet fitness|a (?:small |big |commercial |school |college |hotel )?gym|the (?:school|college|office|apartment) gym)\b/i, (m) => `Trains at ${m[1].toLowerCase().replace(/^my garage$/, 'a garage gym')}`],
  ['place', /\bi (?:only|just) have (?:a )?(?:pair of |set of |some )?(dumbbells|kettlebells?|resistance bands|bands|a barbell|a pull ?up bar)\b/i, (m) => `Only has ${m[1].toLowerCase()} to train with`],
  ['work', /\bi (?:work|am on|do) (night ?shifts?|nights|shift work|rotating shifts|12[- ]hour shifts|long hours|from home)\b|\bi(?:'m| am) on (nights|night shifts?)\b/i, (m) => `Works ${(m[1] ?? m[2]).toLowerCase()}`],
  ['work', /\bi (?:have|work) a (desk|physical|office) job\b|\bi sit (?:at a desk )?all day\b/i, (m) => (m[1]?.toLowerCase() === 'physical' ? 'Has a physical job' : 'Has a desk job')],
  ['work', /\bi travel (?:a lot|often|every week)(?: for work)?\b/i, () => 'Travels a lot'],
  ['event', /\b(?:my|a|the) (wedding|vacation|holiday|beach trip|cruise|reunion|meet|powerlifting meet|bodybuilding show|photo ?shoot|marathon|half marathon|5k|10k|race|season|tryouts|fitness test|competition) (?:is |starts )?(?:coming up )?((?:in|on|by) (?:\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve|january|february|march|april|may|june|july|august|september|october|november|december)\b(?: (?:days?|weeks?|months?|\d{1,2}))?)/i, (m) => `${m[1].charAt(0).toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2].toLowerCase()}`],
  ['sport', /\bi (?:also )?(?:play|do|compete in) (basketball|football|soccer|baseball|softball|volleyball|tennis|hockey|lacrosse|rugby|golf|wrestling|boxing|mma|bjj|jiu ?jitsu|martial arts|track|swimming|crossfit|powerlifting|bodybuilding|climbing|yoga|pilates|pickleball)\b/i, (m) => `Does ${m[1].toLowerCase()}`],
  ['sport', /\bi(?:'m| am) a (runner|swimmer|cyclist|climber|powerlifter|bodybuilder|wrestler|boxer|dancer)\b/i, (m) => `Is a ${m[1].toLowerCase()}`],
  ['dislike', new RegExp(`\\bi (?:really |absolutely |kinda |kind of )?(?:hate|can'?t stand|don'?t like|dislike) (?:doing )?(${THINGS})\\b`, 'i'), (m) => `Doesn't like ${m[1].toLowerCase()}`],
  ['like', new RegExp(`\\bi (?:really |absolutely )?(?:love|enjoy|like) (?:doing )?(${THINGS})\\b`, 'i'), (m) => `Likes ${m[1].toLowerCase()}`],
  ['goal', new RegExp(`\\b(?:i (?:really )?want to|my goal is to|i'?m trying to|trying to|hoping to) (?:be able to )?((?:${LIFTS}) (?:\\d{2,4}(?: ?(?:lbs?|kgs?|pounds))?|my body ?weight|(?:one|two|three|four|five) plates?))\\b`, 'i'), (m) => `Wants to ${m[1].toLowerCase()}`],
  ['goal', /\b(?:i (?:really )?want to|my goal is to|i'?m trying to|hoping to) ((?:do|get) (?:my |a )?(?:first )?(?:\d{1,2} )?(?:pull ?-?ups?|push ?-?ups?|chin ?-?ups?|muscle ?-?ups?|dips?)|run a (?:5k|10k|half marathon|marathon))\b/i, (m) => `Wants to ${m[1].toLowerCase()}`],
]

/** Facts worth keeping from one message. */
export function notice(text: string, now: number): Memory[] {
  const t = text.replace(/[\u2018\u2019]/g, "'").replace(/\bim\b/gi, "I'm")
  const asked = /^\W*(?:please |can you |could you |hey shea,? |shea,? )?(?:remember|don'?t forget|keep in mind|note)(?: that)?:? (?!when\b|how\b|what\b|the time\b)(.{4,120}?)[.!]?$/i.exec(t.trim())
  if (asked) return PRIVATE.test(asked[1]) ? [] : [{ kind: 'asked', text: asked[1].charAt(0).toUpperCase() + asked[1].slice(1), at: now }]
  const out: Memory[] = []
  // Clause by clause, so a private one doesn't cost the rest. "If I train at home" and "should I" are questions, not facts.
  for (const c of t.split(/[.!?\n;]+|,? (?:but|and|so) (?=i\b|my\b)/i)) {
    if (PRIVATE.test(c) || /\b(if|should|can|could|would|do|does|when|what if|used to|don'?t (?:train|lift|work)) (i|my)\b|\bwhat if\b|\bused to\b/i.test(c)) continue
    for (const [kind, re, say] of RULES) {
      const m = re.exec(c)
      if (m && !out.some((x) => x.kind === kind && ONE_OF.has(kind))) out.push({ kind, text: say(m), at: now })
    }
  }
  return out
}

const same = (a: Memory, b: Memory) => a.text.toLowerCase() === b.text.toLowerCase()
const opposite = (a: Memory, b: Memory) => (a.kind === 'like' && b.kind === 'dislike') || (a.kind === 'dislike' && b.kind === 'like')
const thing = (m: Memory) => m.text.toLowerCase().replace(/^(doesn't like|likes) /, '')

/** The new list, and what was added. The newest answer wins where there can only be one. */
export function remember(old: readonly Memory[], found: readonly Memory[]): { list: Memory[]; added: Memory[] } {
  let list = [...old]
  const added: Memory[] = []
  for (const f of found) {
    if (list.some((x) => same(x, f))) continue
    list = list.filter((x) => !(ONE_OF.has(f.kind) && x.kind === f.kind) && !(opposite(x, f) && thing(x) === thing(f)))
    list.push(f); added.push(f)
  }
  return { list: list.slice(-MAX_MEMORIES), added }
}

/** Said as part of a request to keep something SHEA won't keep. */
export const askedPrivate = (text: string) => /^\W*(?:please |can you )?(?:remember|don'?t forget|keep in mind)\b(?! when)/i.test(text) && PRIVATE.test(text)
