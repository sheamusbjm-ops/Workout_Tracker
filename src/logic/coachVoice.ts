// SHEA's personality for the built-in coach: a football coach. Direct, warm, a dry joke now and then.
// One short line in front of an answer, picked to fit what the answer says. The AI gets the same brief in its own
// instructions (server/coach/worker.js), so it is given the plain answer, without these lines.
import type { CoachReply } from './coachEngine'

/** Never a joke here: pain and anything about food, weight or how someone is feeling. */
const STRAIGHT = new Set(['note', 'memory', 'pain', 'calories', 'food_target', 'bodyweight', 'recovered', 'motivation', 'hello', 'thanks', 'help', 'joke', 'roast', 'brag', 'bulk_or_cut', 'term', 'supplements', 'change', 'sleep', 'my_max'])

type Line = [when: RegExp | null, lines: string[]]
/** First match wins. null = whatever the answer says. */
const LINES: Record<string, Line[]> = {
  today: [
    [/already trained today/, ['Put the bag down, champ.', 'I like the energy.']],
    [/rest day or lighter/, ['Easy, tiger.', 'Hold your horses.']],
    [/earned more weight/, ['Big day.', 'Lace up.', 'Bring it in.']],
    [/^\S+.* is next/, ['Lace up.', 'Bring it in.', 'Here\'s the play.', 'Alright, let\'s work.']],
  ],
  short_time: [[null, ['Two-minute drill. Love it.', 'No huddle. Let\'s go.', 'Short clock, no problem.']]],
  ready_up: [[/^Nothing yet/, ['Nobody hangs a banner for almost.', 'Patience.']], [null, ['Nobody gave you that. You earned it.', 'This is what the boring days were for.']]],
  weight: [[/painful/, []], [/top of your range|from .* to /, ['Time to move up.', 'You\'ve earned this.']], [/^Last time/, ['Here\'s your number.', 'I kept the receipts.']]],
  progress: [
    [/is stuck/, ['Everybody hits a wall. We go around it.', 'Happens to good players.']],
    [/is up about|new best/, ['Now we\'re talking.', 'That\'s what I like to see.', 'Put that one on the highlight reel.']],
    [/is down about/, ['Rough stretch. It happens.', 'We\'ve had better months. We\'ll have more.']],
    [/holding steady/, ['Steady is fine. Up is better.']],
  ],
  stuck: [[/hit a new best/, ['Everybody hits a wall. We go around it.', 'Good. A problem we can fix.']]],
  swap: [[/^Instead/, ['Next man up.', 'No problem. Deep bench.']]],
  light_week: [[/in a light week now|looks reasonable/, ['Even starters get a bye week.', 'Bye week. Take it.']], [/^Your plan has/, ['It\'s on the schedule.']], [/doesn't show/, ['You look fine from the sideline.']]],
  volume: [[/you averaged|you averaged/, ['Can\'t coach an empty locker room.']], [/solid amount|isn't the priority/, ['No complaints here.', 'Good work.']], [/^(Average|Lowest)/, ['Let\'s go to the film.', 'I ran the numbers.']]],
  consistency: [[/Showing up more often/, ['The weights were here. Where were you?', 'Can\'t coach an empty locker room.']], [null, ['Showing up is a skill. You\'ve got it.']]],
  week: [[/new best/, ['Film review. Good stuff on here.', 'Good tape this week.']], [null, ['Film review.', 'Let\'s go to the film.']]],
  focus: [[/things? this week/, ['Here\'s the whiteboard.', 'Eyes up here.']]],
  protein: [[null, ['You can\'t build a house without bricks.', 'Muscle is made of the stuff.']]],
  reps: [[null, ['Count them like I\'m watching.', 'Simple one.']]],
  rest: [[null, ['Rest is part of the set. Your group chat isn\'t.', 'Take your time. Not that much time.']]],
  warmup: [[null, ['Nobody walks onto the field cold.', 'Yes, you have to.']]],
  form: [[null, ['Strong and sloppy is still sloppy.', 'Good question. Better than finding out the hard way.']]],
  cardio: [[null, ['Relax, your gains will survive a jog.', 'Nobody ever lost the fourth quarter from too much wind.']]],
  plan: [
    [/too short/, ['I respect the optimism.', 'I coach. I don\'t do miracles.']],
    [/^You're in week/, ['Quick timeout.', 'Here\'s where we stand.']],
    [/^Here's an? /, ['Now you\'re talking.', 'Drew one up for you.', 'Good. Showing up with no plan is just wandering around near weights.']],
  ],
  on_track: [[/Missed days are holding/, ['Straight talk.', 'I\'ll be honest, because that\'s the job.']], [/on track\./, ['You\'re putting in the work.', 'Good drive so far.']], [/^You're in week/, ['Here\'s where we stand.', 'Halftime report.']]],
  plan_why: [[null, ['Fair question.', 'I don\'t draw up plays for fun.']]],
  week_n: [[null, ['Looking ahead. I like it.']]],
  next_lifts: [[/^\S+.* is next/, ['Here\'s your play sheet.', 'Read it, then go do it.']]],
  weight_why: [[/painful|light week/, []], [null, ['Nothing in your plan is random.', 'Fair question.']]],
  when_up: [[null, ['Earn it, then load it.']]],
  time_off: [[/fever/, []], [/won't cost you/, ['Go. Enjoy it.', 'Have a great trip.']], [/lost nothing/, ['Welcome back. No laps.']], [/days, so start/, ['Welcome back. Nobody starts in the fourth quarter.', 'Good to see you. No laps.']]],
  routine_check: [[null, ['Let\'s go to the film.', 'Honest review coming.']]],
  goal_lift: [[/already be there/, ['You might be sandbagging.']], [/isn't moving/, ['Straight talk.']], [/work out to/, ['Good. I like a number on the board.', 'Now that\'s a goal.']]],
}

export function hash(t: string): number {
  let h = 0
  for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** The same reply with a line of personality, most of the time. `turn` keeps repeats of a question from sounding canned. */
export function withVoice(r: CoachReply, text: string, turn: number): CoachReply {
  const topic = r.topic?.split(':')[0]
  if (!topic || STRAIGHT.has(topic) || /\b(pain|hurts?|doctor)\b/i.test(r.text.slice(0, 160))) return r
  const lines = LINES[topic]?.find(([when]) => when === null || when.test(r.text))?.[1] ?? []
  // Every fourth answer goes without, so it never becomes a tic.
  if (lines.length === 0 || turn % 4 === 3) return r
  return { ...r, text: `${lines[(hash(text) + turn) % lines.length]} ${r.text}` }
}
