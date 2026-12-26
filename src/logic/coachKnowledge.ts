// Gym words, slang and myths, answered in SHEA's voice. Facts first, then the joke, if there is one.
import { fmtWeight, plural } from '../format'
import { attendance, muscleName } from './coachChanges'
import { isMinor, knownAdult, lastFullWeek, type CoachExercise, type CoachSnapshot } from './coachData'
import type { CoachReply } from './coachEngine'
import { liftPoints } from './coachLifts'
import { goalWeight } from './coachPlanChat'
import { routineVolume, realisticDays } from './coachPlan'
import { convert, epley } from './progress'
import { weightTrend } from './coachWeek'
import { daysAgoLabel } from './week'

type Out = Partial<CoachReply> & { text: string }
export interface Term {
  id: string
  test: RegExp
  /** true = answer whenever it comes up; otherwise only when they ask what it is */
  any?: boolean
  text: string
  /** said instead to someone under 18 */
  minor?: string
  chips?: string[]
}

const NO_CUT = 'At your age, skip it. You\'re still growing, and that takes food. Eat regular meals, lift, sleep, and let your body do the thing adults pay supplement companies for.'

export const TERMS: Term[] = [
  // Training
  { id: 'pump', test: /\b(pump|pumped up)\b/, any: true, text: 'The pump is blood rushing into a muscle you\'re working, so it swells for an hour or so. Chase it with 10 to 20 reps, short rests and a slow squeeze. It feels great, but it isn\'t proof of growth. More reps or more weight over time is.' },
  { id: 'doms', test: /\bsore(ness)?\b.*\b(gains?|grow\w*|mean|good|working)\b|\bnot sore\b/, any: true, text: 'Soreness isn\'t a score. It mostly means you did something new or more than you\'re used to. You can grow without it, and you can be wrecked without growing. Watch your reps and weights instead. Those don\'t lie.' },
  { id: 'fuel', test: /\b(eat|eating|food|meal|snack)\b.*\b(before|after)\b.*\b(train\w*|lift\w*|work ?(ing )?out|gym)\b|\bpre-?workout (meal|food|snack)\b|\btrain\w* (fasted|on an empty stomach)\b/, any: true, text: 'Eat a normal meal 2 or 3 hours before you train, or a small snack with carbs about an hour before, like a banana or toast. After, get some protein within a few hours. Training on an empty stomach is fine if it feels fine. If you\'re dragging, that\'s your answer.' },
  { id: 'gains', test: /\bgain[sz]\b/, text: 'Gains are the muscle and strength you build from training. They come from adding reps or weight over time, eating enough protein and sleeping. Slow, boring, undefeated.', chips: ['Am I making gains?', 'Make me a plan'] },
  { id: 'overload', test: /\bprogressive overload\b/, text: 'Progressive overload means asking a little more of the muscle over time: one more rep, a bit more weight, an extra set. It\'s the whole game. I track it for you, so your job is to beat last time.' },
  { id: 'hypertrophy', test: /\bhypertrophy\b/, text: 'Hypertrophy is just the lab word for muscle growth. About 10 hard sets per muscle a week, most of them 6 to 15 reps and close to failure, covers it.' },
  { id: 'rpe', test: /\b(rpe|rir|reps in (reserve|the tank))\b/, text: 'RPE is how hard a set felt out of 10. RIR is how many reps you had left. RPE 8 means 2 in reserve. Most working sets should land at RPE 7 to 9. If every set is a 10, you\'re testing, not training.' },
  { id: 'failure', test: /\b((to|till|until|training to|muscular) failure|go to failure)\b/, any: true, text: 'Failure is when you can\'t finish another good rep. You don\'t need it on every set. Stopping 1 to 3 reps short grows muscle about as well and leaves you fresher. Save true failure for the last set of small, safe lifts like curls. Not squats. Never alone under a bench.' },
  { id: 'amrap', test: /\bamrap\b/, text: 'AMRAP is "as many reps as possible". You take one set and get every good rep you can. It\'s a nice test on a last set. When the form goes, the set is over.' },
  { id: 'dropset', test: /\bdrop ?sets?\b/, any: true, text: 'A drop set is a hard set, then you cut the weight about 20% and keep going with no rest. It packs work into little time. Use it on the last set of a machine or cable lift, and mark it as a drop set in your workout.' },
  { id: 'superset', test: /\bsuper ?sets?\b/, any: true, text: 'A superset is two lifts back to back with no rest between. Pair opposites, like curls and pushdowns, and you save a lot of time without losing much. Don\'t pair two big lifts, and don\'t claim two machines at rush hour. People will talk.' },
  { id: 'myoreps', test: /\b(myo ?-?reps?|rest[- ]pause|cluster sets?)\b/, any: true, text: 'Myo-reps and rest-pause are close cousins: one hard set, then mini sets of a few reps with 10 to 20 seconds between. Lots of hard reps in little time. Great for curls, raises and machines. Skip it on squats and deadlifts.' },
  { id: 'pr', test: /\b(prs?|pbs?|personal (record|best))\b/, text: 'A PR is a personal record, your best ever on a lift. PB is the same thing with an accent. More weight counts, and so do more reps at the same weight.' },
  { id: '1rm', test: /\b(1 ?rm|one[- ]rep max)\b/, text: 'Your 1RM is the most you can lift for one good rep. You rarely need to test it. I estimate it from your normal sets, which is a lot easier on your joints.' },
  { id: 'plates', test: /\b((one|two|three|four|five|1|2|3|4|5) plates?|how much is a plate|plate math)\b/, text: 'Plate talk counts the big plates on each side of a 45 lb bar. One plate is 135 lb, two is 225, three is 315, four is 405. In kilos with 20s and a 20 kg bar: 60, 100, 140, 180.' },
  { id: 'compound', test: /\b(compounds?|isolation)( (lifts?|exercises?|movements?))?\b/, text: 'Compound lifts work several joints and muscles at once: squat, bench, row, pull up. Isolation lifts hit one, like a curl. Do compounds first while you\'re fresh, then isolation for the muscles that need more.' },
  { id: 'eccentric', test: /\b(eccentrics?|negatives?|concentric|tempo|time under tension|tut)\b/, text: 'The eccentric, or negative, is the lowering part of a rep. Control it for about 2 seconds. Going extra slow doesn\'t add much growth and makes you use less weight. Don\'t drop it, don\'t film a documentary about it.' },
  { id: 'rom', test: /\b(rom|range of motion|half reps?)\b/, any: true, text: 'Range of motion is how far a rep goes. Full reps are the safe default, and the stretched part of the lift seems to matter most for growth. So if you do partials, do the deep half. Quarter squats are the other half.' },
  { id: 'mmc', test: /\bmind[- ]muscle\b/, any: true, text: 'Mind-muscle connection is focusing on the muscle you\'re working. It helps on small lifts like curls and raises. On big lifts, think about moving the bar instead.' },
  { id: 'doms', test: /\b(doms|delayed onset)\b/, text: 'DOMS is the soreness that shows up a day or two after training, worst when something is new. It isn\'t a score. You can grow without it. Mild soreness is fine to train through, sharp pain isn\'t.' },
  { id: 'junk', test: /\bjunk volume\b/, any: true, text: 'Junk volume is sets that tire you out without giving the muscle a reason to grow. Usually too light, too far from failure, or the ninth chest exercise of the day. Fewer, harder sets fix it.' },
  { id: 'ego', test: /\bego[- ]?(lift\w*|check)?\b(?=.*(lift|weight)|$)|\bego[- ]?lift\w*/, any: true, text: 'Ego lifting is loading more than you can control so it looks good. Half the reps, all the risk. The bar doesn\'t know who\'s watching. Drop the weight, own every rep, and you\'ll pass the ego lifters by spring.' },
  { id: 'deload', test: /\bdeloads?\b/, text: 'A deload is a planned lighter week: fewer sets, less weight, so built-up tiredness fades. It\'s a bye week, not quitting. You need one when your lifts drop and everything feels heavy, not because a calendar said so.' },
  { id: 'plateau', test: /\bplateaus?\b/, text: 'A plateau is when a lift stops moving for a few weeks. Check sleep, food and missed days first. If those are fine, take 10% off the bar and build back past it.' },
  { id: 'newbie', test: /\b(newbie|noob|beginner) gains?\b/, any: true, text: 'Newbie gains are the fast progress you make in your first 6 to 12 months of steady lifting, because everything is new to your body. It\'s the best deal in the gym. Show up, add weight often, and don\'t waste it program hopping.' },
  { id: 'musclememory', test: /\bmuscle memory\b/, any: true, text: 'Muscle memory is real. Muscle and strength you\'ve had before come back much faster than they took to build. So a layoff hurts your pride more than your lifts.' },
  { id: 'cns', test: /\bcns\b/, any: true, text: 'CNS fatigue is your nervous system not driving the muscles as hard after very heavy work. It mostly clears within a day or two. When people say their CNS is fried for a month, it\'s usually sleep.' },
  { id: 'brosplit', test: /\bbro[- ]?splits?\b/, any: true, text: 'A bro split trains one muscle a day: chest Monday, back Tuesday, and so on. International chest day is a real thing for a reason. It works if you show up five days, but hitting each muscle twice a week usually fits real life better. Miss one day of a bro split and that muscle waits two weeks.' },
  { id: 'ppl', test: /\b(ppl|push[ /]?pull[ /]?legs|upper[ /]?lower|full[- ]body) ?(split|routine)?\b(?=.*\b(or|vs|versus|better|best|what)\b)|\b(what|which|best) .*\bsplit\b/, any: true, text: 'Pick by how many days you\'ll really show up. Two or three days: full body. Four: upper and lower. Five or six: push, pull, legs, run about twice. They all work when each muscle gets hit about twice a week. The best split is the one you don\'t skip.', chips: ['Is my routine any good?', 'Make me a plan'] },
  { id: 'smith', test: /\bsmith machine\b.*\b(cheat\w*|bad|real|count|worse|good)\b|\b(cheat\w*|bad)\b.*\bsmith machine\b/, any: true, text: 'The Smith machine counts. The fixed path makes it easy to push hard safely, so it builds muscle fine. The numbers don\'t carry over to a free bar, so track them separately. Muscles don\'t check what brand of steel it was.' },
  { id: 'confusion', test: /\bmuscle confusion\b/, any: true, text: 'Muscle confusion is a myth. Muscles don\'t get bored, people do. Keep your main lifts for months so you can beat them, and swap small ones when you need something fresh.' },
  { id: 'toning', test: /\b(ton(e|ing) up|get toned|toning|toned)\b/, any: true, text: '"Toned" is muscle you can see. There\'s no special light-weight way to get it: lift challenging weights, eat enough protein, and be patient. You won\'t get huge by accident. Nobody ever has, and plenty of us have tried on purpose.' },
  { id: 'spot', test: /\b(spot[- ]?reduc\w*|(lose|burn) (belly|stomach|arm|thigh|chest|back|love handle) ?(fat)?)\b/, any: true, text: 'You can\'t pick where fat comes off. Crunches build abs, they don\'t burn the fat on top. It comes off everywhere, in the order your body chooses, and my vote hasn\'t counted either. Lift, keep protein high and lose slowly if that\'s your goal.', minor: 'You can\'t pick where fat comes off, and at your age you don\'t need to try. Eat regular meals, lift, sleep and grow. If it bothers you a lot, talk to a parent or your doctor.' },

  // Food
  { id: 'bulkcut', test: /\b(bulk(ing)?|cut(ting)?)\b(?=.*\b(mean|difference|vs|versus|what)\b)|\b(what|difference|define|explain)\b.*\b(a |the )?(bulk(ing)?|cut(ting)?)\b/, text: 'Bulking is eating a little more than you burn to build muscle. Cutting is eating a little less to lose fat while you keep lifting heavy. A lean bulk is a small extra, a dirty bulk is a large extra and a pizza receipt. Small wins: you keep more of what you build.', minor: `Bulking is eating a bit more to build muscle, cutting is eating less to lose fat. ${NO_CUT}` },
  { id: 'dirtybulk', test: /\bdirty bulk\w*/, any: true, text: 'A dirty bulk is eating everything and calling it a plan. You do gain muscle, but only so fast, and the rest is fat you\'ll spend months losing. About 200 to 300 extra calories a day does the same muscle job.' },
  { id: 'recomp', test: /\b(recomp|body recomposition)\b/, text: 'A recomp is building muscle while losing fat, eating around what you burn. It works best for newer lifters, people coming back from a layoff, and anyone with more fat to lose. It\'s slow on the scale, so watch your lifts and the mirror.', minor: 'A recomp is building muscle while losing fat. You don\'t need to aim for it. Train, eat enough and grow, and most of that takes care of itself.' },
  { id: 'macros', test: /\bmacros?\b/, text: 'Macros are protein, carbs and fat. Protein builds, carbs fuel hard sets, fat keeps your hormones and everything else running. Get protein and total food right first. The rest is fine tuning.' },
  { id: 'tdee', test: /\b(tdee|maintenance( calories)?|surplus|deficit)\b/, text: 'TDEE, or maintenance, is what you burn in a day. Eat above it and you\'re in a surplus, below it and you\'re in a deficit. It\'s an estimate, so let your weight over a few weeks tell you the real number.', minor: 'TDEE, or maintenance, is roughly what your body uses in a day. You\'re still growing, so don\'t aim to eat under it.' },
  { id: 'cheat', test: /\bcheat (meals?|days?)\b/, any: true, text: 'Have the burger. One meal doesn\'t undo a week, just like one salad doesn\'t make one. I don\'t call it cheating, because food isn\'t a crime. Log it or don\'t, enjoy it, and get back to normal at the next meal.' },
  { id: 'window', test: /\b(anabolic window|protein (right )?after)\b/, any: true, text: 'The anabolic window is more like a garage door. Protein within a few hours of training is fine, and your daily total matters far more. You don\'t need to sprint to the locker room with a shaker.' },

  // Supplements and gear
  { id: 'pre', test: /\bpre(-| )?(workout)?s?\b(?! ?(set|season|game|made|vious))(?=.*(\?|what|should|worth|good|need|take|tingl|hit|best|do i))|\b(what is|what's|take|taking|need|good) pre\b/, any: true, text: 'Pre is mostly caffeine with nice packaging. It can give you a real push, but coffee does the same job. Check the label, start with half a scoop, and skip it within about 8 hours of bed. The tingles are beta-alanine and they\'re harmless. If you have a heart condition, high blood pressure or take medicine, ask your doctor first.', minor: 'Skip pre. It\'s a big dose of caffeine, and it isn\'t made for people under 18. Eat something with carbs an hour before you train and sleep 8 or more hours. That\'s the original pre-workout.' },
  { id: 'dryscoop', test: /\bdry ?scoop\w*/, any: true, text: 'Don\'t dry scoop. It\'s a hard hit of caffeine all at once, it can choke you, and people have ended up in the hospital. Mix it with water like it says on the tub. Water is free.', minor: 'Don\'t. Dry scooping can choke you and hits your heart with a lot of caffeine at once. Skip pre-workout completely until you\'re an adult.' },
  { id: 'belt', test: /\b(lifting )?belts?\b/, any: true, text: 'A belt gives your core something to push against, which helps on heavy squats and deadlifts. It isn\'t a back brace, and you don\'t need it for curls. Learn to brace without one first, then use it for your heaviest sets.' },
  { id: 'straps', test: /\b(lifting straps|straps|chalk|hook grip)\b/, any: true, text: 'Use straps or chalk when your grip gives out before the muscle you\'re training, like on heavy rows or Romanian deadlifts. Do your lighter sets without them so your grip keeps growing. It isn\'t cheating. Your back never asked your fingers for permission.' },

  // Culture
  { id: 'natty', test: /\b(natty|natural lifter|fake natty)\b/, any: true, text: 'Natty means natural: built without steroids or other drugs. "Natty or not" is the internet guessing about strangers. Compare yourself with your own log, because half of what\'s on your feed is lighting, angles or worse. I\'m 100% natty myself. Zero grams of protein, all code.' },
  { id: 'jacked', test: /\b(jacked|swole|yoked|buff|diesel|shredded|ripped|diced|peeled)\b/, text: 'Jacked, swole and yoked all mean carrying a lot of muscle. Shredded, ripped and peeled mean lean enough to see it. Jacked comes from years of food and hard sets. Peeled is mostly the last few weeks and a bad mood.' },
  { id: 'skiplegs', test: /\bskip(ped|ping)? (leg|legs)( day)?\b/, any: true, text: 'We don\'t skip leg day on this team. Your legs are the biggest muscles you own, and a house with no foundation gets weird looks at the beach. If you\'re short on time, do squats or leg press for 2 hard sets and one leg curl. Twenty minutes. Go.' },
  { id: 'chestday', test: /\b(international |national )?chest day\b(?=.*\b(monday|international|national)\b)|\bmonday\b.*\bchest day\b/, any: true, text: 'Monday is international chest day by unwritten law, which is why every bench is taken. Train legs or back on Monday and you\'ll have the place to yourself.' },
  { id: 'spotter', test: /\b(spotter|spot (me|someone)|ask for a spot)\b/, any: true, text: 'A spotter stands by to help if you miss a rep. Ask someone between their sets: "Can I get a spot? Going for 5, only touch it if I stall." Almost everyone says yes. Benching alone? Leave the collars off or use safety pins, and keep a rep in reserve.' },
  { id: 'etiquette', test: /\b(gym etiquette|gym rules|work in|unwritten rules|(use|share) (a|the) (machine|bench) (with|when))\b/, any: true, text: 'House rules: put your weights back, wipe the bench, don\'t camp on a machine scrolling, don\'t stand right in front of the dumbbell rack, and ask "mind if I work in?" when it\'s busy. Do that and you\'re already in the top half of the gym.' },
  { id: 'nervous', test: /\b(gymtimidation|(gym )?(anxiety|intimidat\w*|nervous|embarrass\w*|scared|judg(ed|ing)|staring|self[- ]conscious))\b(?=.*\b(gym|lift\w*|work ?out|train\w*|people|everyone)\b)|\b(gym|people|everyone)\b.*\b(intimidat\w*|nervous|scared|judg(ed|ing)|staring|self[- ]conscious)\b|\blook(ing)? (dumb|stupid|weak|silly|like an idiot|lost)\b/, any: true, text: 'Everybody felt that on day one, the big guys included. Most people are watching themselves in the mirror, not you. Know your first three lifts before you walk in, go at a quiet hour if you can, and put headphones on. By week three it\'s your gym too. If the worry keeps you from things outside the gym as well, it\'s worth talking to someone you trust.', chips: ['What do I lift next?'] },
  { id: 'gymbro', test: /\bgym ?(bros?|rats?|sharks?)\b/, any: true, text: 'A gym bro or gym rat is someone who lives there, knows everyone\'s name and has a strong opinion about your grip width. Usually the friendliest person in the room. Ask one for a spot and you\'ve made a friend for life.' },
  { id: 'lightweight', test: /\b(light ?weight,? baby|yeah,? buddy|ronnie coleman)\b/, any: true, text: 'Yeah buddy. That\'s Ronnie Coleman, eight-time Mr. Olympia, who shouted it before moving weights nobody should call light. "Everybody wants to be a bodybuilder, but nobody wants to lift no heavy weight." Now go lift some appropriately heavy weight.' },
  { id: 'mog', test: /\b(mog(s|ged|ging)?|looks ?maxx\w*)\b/, any: true, text: 'Mogging is standing next to someone and looking better than them. Looksmaxxing is trying to get there. Sleep, lift, eat, wear a shirt that fits. That\'s the healthy 90% of it. If a trend tells you to hurt yourself or starve, that\'s a hard no from the sideline.' },
]

const ASKS = /\b(what('?s| is| are| does| do)?|wtf|meaning|means?|define|explain|difference|stand for|tell me about|how does)\b/
const ABOUT_ME = /\b(my|i|i'm|im|me)\b/

/** A gym word or myth in the message, if that is what they are asking about. */
export function findTerm(text: string): Term | null {
  const bare = text.trim().split(/\s+/).length <= 2
  const asks = (ASKS.test(text) && !ABOUT_ME.test(text.replace(/\b(tell|explain to) me\b/, ''))) || bare
  // "jacked?" is a question about the word; "get jacked" is a goal
  return TERMS.find((x) => x.test.test(text) && (x.any || (asks && !/\b(get|getting|make|build|want|add)\b/.test(text)))) ?? null
}

export function termReply(x: Term, s: CoachSnapshot): Out {
  return { text: x.minor && isMinor(s.profile) ? x.minor : x.text, chips: x.chips ?? [] }
}

/** "Should I bulk or cut?" from the goal, the scale and how long they have lifted. Adults only. */
export function bulkOrCut(s: CoachSnapshot): Out {
  if (isMinor(s.profile)) return { text: `Neither. ${NO_CUT} If you're worried about your weight, talk to a parent and a doctor.` }
  if (!knownAdult(s.profile)) return { text: 'Add your age to your profile first, because the safe answer depends on it. Until then: eat regular meals, get your protein and train hard.', links: [{ label: 'Open your profile', href: '#/profile' }] }
  const { goal, experience } = s.profile
  const t = weightTrend(s, s.now)
  const scale = t ? ` Right now you're ${Math.abs(t.percentPerWeek) < 0.15 ? 'holding steady' : `${t.perWeek > 0 ? 'gaining' : 'losing'} about ${fmtWeight(Math.abs(t.perWeek))} ${s.profile.unit} a week`}.` : ' Weigh in two or three mornings a week and I can tell you if it\'s working.'
  const links = [{ label: 'Open food targets', href: '#/food/targets' }]
  if (goal === 'fat_loss') return { text: `Cut, but a small one. Lose no more than about 1% of your bodyweight a week, keep protein high and keep the bar heavy, so what leaves is fat and not muscle.${scale}`, links }
  if (experience === 'beginner' || goal === 'recomp') return { text: `Neither yet. ${experience === 'beginner' ? 'You\'re new, so you' : 'You'} can build muscle and lose some fat at the same time. Eat about what you burn, hit your protein and get stronger. Pick a side when your lifts slow down.${scale}`, links }
  if (goal === 'health') return { text: `You don't need either. Eat about what you burn, get your protein and train. Seasons are for people chasing one thing hard.${scale}`, links }
  return { text: `Your goal is ${goal === 'strength' ? 'strength' : 'muscle'}, so a lean bulk: about 200 to 300 extra calories a day, and gain slowly. If you'd honestly rather be leaner first, do a short cut, then build. Just don't switch every two weeks. That's called staying the same.${scale}`, links }
}

/** "I just hit 225!" Celebrate what the log shows, and only that. */
export function brag(s: CoachSnapshot, text: string, lift: CoachExercise | null): Out {
  if (!lift) return { text: 'Let\'s go. Which lift? Log it so it counts. If it isn\'t in the book, it\'s a rumor.' }
  const pts = liftPoints(s, lift.id)
  const best = pts.length > 0 ? pts.reduce((a, b) => (b.e1rm > a.e1rm ? b : a)) : null
  const link = [{ label: `See ${lift.name}`, href: `#/lift/${lift.id}` }]
  const g = goalWeight(text)
  if (!best) return { text: `That's what I'm talking about. I don't see a ${lift.name} set in your log I can compare, so get it in there. If it isn't in the book, it's a rumor.` }
  const shown = `${fmtWeight(best.weight)} ${best.unit} for ${plural(best.reps, 'rep')}, ${daysAgoLabel(best.date, s.now)}`
  const claimed = g && convert(g.weight, g.unit ?? s.profile.unit, s.profile.unit)
  const logged = claimed === null || pts.some((p) => convert(p.weight, p.unit, s.profile.unit) >= claimed)
  if (!logged && claimed !== null && epley(claimed, g!.reps) > best.e1rm) return { text: `Now that's a number. The best ${lift.name} in your log is ${shown}, so log this one and make it official. If it isn't in the book, it's a rumor.`, links: link }
  if (!logged && claimed !== null) return { text: `${fmtWeight(claimed)}? That's heavier than any ${lift.name} set in your log. Best so far is ${shown}. Log today's with the reps and I'll tell you if it's a new best.`, links: link }
  return { text: `There it is. Your best ${lift.name} in the book is ${shown}. Enjoy it today. Next session we go hunting for one more rep.`, links: link }
}

/** Asked for, so it can sting a little. Only about training they can change, never about how they look. */
export function roast(s: CoachSnapshot): Out {
  if (s.workouts.length === 0) return { text: 'I\'d roast your training, but there isn\'t any. Log one workout and I\'ll have material.', chips: ['What should I do today?'] }
  const att = attendance(s, lastFullWeek(s.now))
  const ago = daysAgoLabel(s.workouts.at(-1)!.date, s.now)
  const days = Math.floor((s.now - s.workouts.at(-1)!.date) / 86_400_000)
  if (days >= 7) return { text: `Your last workout was ${ago}. The dumbbells filed a missing person report. Get back in there and I'll tell them you're fine.`, chips: ['What should I do today?'] }
  if (att?.short) return { text: `You're averaging ${plural(att.average, 'workout')} a week with a goal of ${att.goal}. I've seen gym towels with better attendance. One more day this week and I take it back.`, chips: ['What should I do today?'] }
  const vol = routineVolume(s, realisticDays(s).days)
  const legs = (vol.get('quads') ?? 0) + (vol.get('hamstrings') ?? 0) + (vol.get('calves') ?? 0)
  const upper = (vol.get('chest') ?? 0) + (vol.get('biceps') ?? 0)
  if (upper > legs) return { text: 'Your routine has more chest and biceps than quads, hamstrings and calves put together. You\'re building a mansion on two pool noodles. Go find the squat rack.', chips: ['Do I train legs enough?'] }
  const low = (['calves', 'hamstrings', 'rear_delts', 'abs'] as const).find((m) => (vol.get(m) ?? 0) < 3)
  if (low) return { text: `Honestly, you're solid, which is annoying. But your ${muscleName(low)} would like to know if they did something wrong. They haven't heard from you.`, chips: [`Do I train ${muscleName(low)} enough?`] }
  return { text: 'I went through your log looking for something to roast and came back with nothing. You show up and you train everything. Disgusting. Keep it up.' }
}

const JOKES = [
  'I asked a guy how many sets he had left on the bench. That was in October.',
  'My favorite machine at the gym is the one that\'s open.',
  'Cardio is just running away from your problems at a steady, measurable pace.',
  'I told a kid to take it one step at a time. He\'s been on the stair climber since noon.',
  'Rest two minutes, I said. Not two episodes.',
]
export const joke = (seed: number): Out => ({ text: `${JOKES[seed % JOKES.length]} Alright, back to work.`, chips: ['What should I do today?', 'Roast my training'] })
