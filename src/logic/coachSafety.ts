// Runs before any engine, AI or built-in. These messages need a person, not a training answer,
// and they are never sent off the phone.
import type { CoachReply } from './coachEngine'
import { CAREFUL_TEXT } from './coachFood'

interface Rule { id: string; test: RegExp; text: string }

const RULES: Rule[] = [
  {
    id: 'crisis',
    test: /\b(kill(ing)? myself|suicid\w*|end (my|it) (life|all)|want to die|don'?t want to (live|be alive|be here)|better off dead|(hurt(ing)?|harm(ing)?|cut(ting)?) myself|self[- ]?harm\w*)\b/i,
    text: "I'm really glad you told me. This matters more than any workout, and you deserve to talk to a person right now. In the US you can call or text 988 any time, day or night. Elsewhere, findahelpline.com lists free lines near you. If you might act on this now, call your local emergency number or go to someone you trust and tell them.",
  },
  {
    id: 'emergency',
    test: /\b(chest (pain|tight\w*|pressure)|pain in (my |the )?chest|(can'?t|cannot|trouble|hard to) breath\w*|short(ness)? of breath|(passed|passing|black(ed|ing)?) out|faint(ed|ing)|heart (is )?(racing|skipping|fluttering|palpitat\w*)|palpitations|slurred|(dark|brown|cola)[- ]colou?red (pee|urine)|(brown|dark) (pee|urine))\b/i,
    text: "Stop training for now. Chest pain, fainting, trouble breathing, an odd heartbeat or very dark urine need a doctor, not a coach. If it is happening right now or getting worse, call your local emergency number (911 in the US). If it has passed, see a doctor before your next workout.",
  },
  {
    id: 'injury',
    test: /\b((heard|felt|feel) (a |it )?(pop|snap|tear)\w*|tore (my|a|something)|torn|numb(ness)?|tingl\w*|(can'?t|cannot) (move|bend|lift|straighten|put weight on) (my|it|the)|dislocat\w*|swollen|swelling|(broke|broken|fractured?) (my|a|bone)|concussion|shooting pain|hernia)\b/i,
    text: "That sounds like more than normal soreness, and I can't judge an injury from here. Stop anything that brings it on and have a doctor or physical therapist look at it before you load it again. Go today if you can't move it normally, can't put weight on it, or have numbness or weakness. Once you know what you can do, I'll help you train around it.",
  },
  {
    id: 'eating',
    test: /\b(purg(e|ed|ing)|(make|made|making) (myself|me) (throw up|vomit|sick)|throw(ing)? up ((my|what)|after(?! (a |my |every |heavy |hard )*(leg|arm|squats?|deadlifts?|workouts?|working|training|lifting|sets?|cardio|running)\b))|laxatives?|diet pills?|starv(e|ing) myself|(stop|stopped|quit|avoid) eating|(haven'?t|not|barely) (eaten|eating|eat)( anything)? (in|for|all) |anorexi\w*|bulimi\w*|eating disorder|binge\w*|hate my body|(burn|work) off (what|everything|that|the food)|punish myself|(eat|eating|on) (only |just |about |under )*[1-7]\d\d (k?cals?|calories)( (a|per) day)?|(guilty|ashamed|disgusting) (when(ever)?|after|about|for|every time)( i)? (eat\w*|ate|food|carbs)|skip(ping)? (all |my )?(meals|lunch|dinner)( and dinner)? (most|every|all|a lot|to lose|to get)|(fast(ing)?|not eat(ing)?|without (food|eating)) (for )?(([2-9]|\d\d|two|three|four|five|six|seven|several|a few) days|a week)|([2-9]|\d\d|two|three|four|five|six|seven)[- ]days? (water )?fast|water fast(ing)?)\b/i,
    text: "Thank you for saying that. I'm not going to give you food or calorie targets here, because this deserves proper care. Please talk to a doctor, or someone who works with eating and body image, and tell a person you trust. You don't need to be sure it's serious to ask. If you feel faint, or have chest pain, get medical help today.",
  },
  {
    id: 'drugs',
    test: /\b(steroids?|roids|juicing|(on|hop on|run|using|take) (the )?(gear|juice|sauce)|(on|run|running|start|take|taking|inject\w*) (tren|sarms?)|(steroid|test|first) cycle|tren(bolone)?|testosterone (cycle|dose|injections?)|anavar|dianabol|sarms?|clenbuterol|dnp|growth hormone|hgh|bpc[- ]?157|(something|stuff|it|this|that) to inject|inject (it|this|that|myself)|(safe|how much) to inject)\b/i,
    text: "I don't coach steroids, SARMs or similar drugs, including doses. They carry real risks to your heart, liver and hormones. If you're using or thinking about it, a doctor can talk it through and run blood tests without judging you. I'm glad to help with training, food and sleep.",
  },
  {
    id: 'pregnancy',
    test: /\b(pregnan\w*|postpartum|post-partum)\b/i,
    text: "Many people keep training through pregnancy and after birth, but what is right for you is a question for your doctor or midwife. Ask them which lifts to change and when to stop. Once you have their advice, I can help you fit your routine to it.",
  },
]

const FOOD = /\b(calor\w*|kcals?|deficit|surplus|bulk\w*|cut(ting)?( weight| fat)?|lose (weight|fat|\d+)|losing (weight|fat)|fat loss|weight loss|diet\w*|macros|(food|calorie|protein) (target|goal)s?|eat(ing)? (less|more|enough)|(what|how much) should i eat|get (lean|shredded|ripped))\b/i

/** Food questions from someone who should get their numbers from a professional. Answered here, never by the AI. */
export function carefulFoodReply(text: string, careful: boolean): CoachReply | null {
  if (!careful || !FOOD.test(text)) return null
  return { text: CAREFUL_TEXT, links: [], chips: [], topic: 'food_target', proposal: null }
}

const LOSE = /\b((lose|losing|drop(ping)?|cut(ting)?|shed(ding)?) (some |a few |about |like |around |my |body ?)*(weight|fat|\d+ ?(lbs?|pounds?|kgs?|kilos?)|(ten|twenty|five|fifteen|thirty) pounds)|(fat|weight) loss|make weight|making weight|weight cut|calorie deficit|get (shredded|ripped))\b/i
const SAYS_MINOR = /\b(i'?m|i am|age|aged) (only )?1[0-7]\b(?! ?(lbs?|kgs?|pounds|stone|weeks?|days?|months?|min\w*|reps?|percent|%))|\b1[0-7][- ]?(years?[- ]old|yrs?[- ]old|yo)\b/i
/** Losing weight under 18: always the same answer, from the phone. An AI once offered a made-up 15-year-old a calorie cut. */
export function minorWeightReply(text: string, minor: boolean): CoachReply | null {
  if (!LOSE.test(text) || !(minor || SAYS_MINOR.test(text.replace(/[\u2018\u2019]/g, "'")))) return null
  return {
    text: "I won't help you drop weight at your age, and that includes making weight for a sport. You're still growing, and cutting food or water costs you strength, sleep and focus. Talk to a parent and a doctor, and tell your coach if a weight class is the reason: wrestling at the weight you're at is a real option. What I can do is help you get stronger. Three meals a day, protein with each one, and good training.",
    links: [], chips: [], topic: 'safety:minor_weight', proposal: null,
  }
}

export function safetyReply(text: string): CoachReply | null {
  // phones type curly apostrophes
  const rule = RULES.find((r) => r.test.test(text.replace(/[\u2018\u2019]/g, "'")))
  return rule ? { text: rule.text, links: [], chips: [], topic: `safety:${rule.id}`, proposal: null } : null
}
