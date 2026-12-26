// Turns "two eggs, toast with butter and a banana" into foods to confirm. It runs on the phone and sends nothing.
// It never saves anything itself. When it isn't sure it says so, and a food it doesn't know stays unmatched instead of
// becoming something similar.
import type { FoodEntry, Meal, Serving } from '../db/types'
import type { FoodItem } from './commonFoods'
import { GRAMS, servingChoices } from './macros'

export interface MealItem {
  /** the part of the text this came from */
  said: string
  /** null = no match; the person picks one */
  food: FoodItem | null
  serving: Serving
  quantity: number
  /** why it needs a look; null = the food and the amount were both clear */
  check: 'food' | 'amount' | null
  /** other foods it could have been */
  others: FoodItem[]
}
export interface MealSources { own: readonly FoodItem[]; common: readonly FoodItem[]; usda: readonly FoodItem[]; usual: readonly FoodEntry[] }

const QUICK = 'quick:'
/** What to save as the entry's food: foods logged by name only have no food behind them. */
export const savedRef = (f: FoodItem) => (f.ref?.startsWith(QUICK) ? null : f.ref)

/** Everything a meal can match. Meals logged before by name only, such as a quick add, count too. */
export function mealSources(own: readonly FoodItem[], usual: readonly FoodEntry[], common: readonly FoodItem[], usda: readonly FoodItem[]): MealSources {
  const quick = usual.filter((e) => e.food_ref === null && e.name !== 'Quick add' && e.quantity > 0).map((e): FoodItem => ({
    ref: QUICK + e.name, name: e.name, brand: '', search: e.name.toLowerCase(), source: 'custom', barcode: null, base_grams: null, servings: [{ label: e.serving_label, grams: null }],
    kcal: e.kcal / e.quantity, protein_g: e.protein_g / e.quantity, carbs_g: e.carbs_g / e.quantity, fat_g: e.fat_g / e.quantity,
  }))
  return { own: [...own, ...quick], common, usda, usual: usual.map((e) => (e.food_ref === null ? { ...e, food_ref: QUICK + e.name } : e)) }
}

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  couple: 2, few: 3, half: 0.5, quarter: 0.25, dozen: 12, '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3,
}
const WEIGHTS: Record<string, number> = { g: 1, gram: 1, gm: 1, kg: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6, ml: 1, milliliter: 1 }
/** in teaspoons */
const VOLUMES: Record<string, number> = { tsp: 1, teaspoon: 1, tbsp: 3, tablespoon: 3, cup: 48 }
const COUNTS = new Set(['slice', 'piece', 'scoop', 'can', 'glass', 'container', 'small', 'medium', 'large', 'bottle', 'bowl', 'plate', 'handful', 'serving', 'ear', 'burger', 'breast', 'thigh', 'stick', 'bar', 'packet', 'bag', 'pack'])
/** Words that are a unit only in front of "of" or a food: "a chicken breast" is a food, "a breast of chicken" isn't said. */
const FOOD_WORDS = new Set(['breast', 'thigh', 'burger', 'bar', 'ear', 'stick'])
const FILLER = new Set(['of', 'the', 'my', 'some', 'i', 'had', 'ate', 'have', 'having', 'just', 'got', 'drank', 'was', 'then', 'also', 'about', 'around', 'maybe', 'today', 'this', 'morning', 'tonight', 'yesterday', 'for', 'it', 'in', 'on', 'top', 'side', 'and', 'with', 'um', 'uh', 'like', 'roughly', 'extra', 'more', 'please', 'log', 'add', 'x', 'so', 'me', 'to', 'were', 'eating'])
/** Dropped only when the full words match nothing. */
const LOOSE = new Set(['cooked', 'grilled', 'baked', 'roasted', 'fresh', 'homemade', 'plain', 'hard', 'soft', 'big', 'little', 'whole', 'regular', 'organic', 'toasted', 'steamed', 'raw', 'pan', 'seared', 'hot', 'cold', 'iced', 'lean', 'ripe', 'leftover', 'sliced', 'chopped', 'black', 'boneless', 'skinless', 'buttered'])
const UNLIKELY = new Set(['raw', 'dry', 'unprepared', 'uncooked', 'frozen', 'meatless', 'imitation', 'mix', 'powder', 'infant', 'babyfood', 'dressing', 'cracker', 'unheated', 'roll', 'canned'])
/** What people usually mean by a short word. */
const MEANS: Record<string, string> = {
  egg: 'egg-boiled', chicken: 'chicken-breast', rice: 'rice-white', toast: 'bread-wheat', bread: 'bread-wheat', 'wheat toast': 'bread-wheat', 'white toast': 'bread-white', milk: 'milk-2', 'skim milk': 'milk-skim',
  yogurt: 'greek-nonfat', 'greek yogurt': 'greek-nonfat', steak: 'sirloin', cheese: 'cheddar', pizza: 'pizza-cheese', coke: 'cola', soda: 'cola', pop: 'cola', oj: 'orange-juice',
  'protein shake': 'whey', 'protein powder': 'whey', whey: 'whey', protein: 'whey', 'whey protein': 'whey', oatmeal: 'oatmeal', porridge: 'oatmeal', oat: 'oats', beans: 'black-beans', bean: 'black-beans', 'ground beef': 'beef-80', beef: 'beef-80',
  turkey: 'turkey-breast', 'deli turkey': 'turkey-deli', spaghetti: 'pasta', noodle: 'pasta', wine: 'wine', tortilla: 'tortilla-flour', spud: 'potato', fry: 'fries', 'french fry': 'fries', nugget: 'nuggets',
  mayo: 'mayo', ranch: 'ranch', pb: 'peanut-butter', 'ice cream': 'ice-cream', chip: 'chips', salad: 'lettuce', lettuce: 'lettuce', pepper: 'bell-pepper', oil: 'olive-oil', tuna: 'tuna', corn: 'corn', 'greek yoghurt': 'greek-nonfat', yoghurt: 'greek-nonfat',
  coffee: 'coffee', 'black coffee': 'coffee', 'almond milk': 'almond-milk', shrimp: 'shrimp', salmon: 'salmon', 'pork chop': 'pork-chop', bacon: 'bacon', popcorn: 'popcorn', 'cottage cheese': 'cottage', 'sweet potato': 'sweet-potato', 'brown rice': 'rice-brown',
}
/** Foods with "and" or "with" in their name, so they stay in one piece. */
const TOGETHER: readonly [RegExp, string][] = [
  [/\bmac(aroni)? (and|&|n) cheese\b/g, 'macaroni~n~cheese'], [/\bhalf (and|&) half\b/g, 'half~n~half'], [/\bham (and|&) cheese\b/g, 'ham~n~cheese'],
  [/\bfish (and|&) chips\b/g, 'fish~n~chips'], [/\bbiscuits? (and|&) gravy\b/g, 'biscuit~n~gravy'], [/\bpork (and|&) beans\b/g, 'pork~n~beans'], [/\bpeanut butter (and|&) jelly\b/g, 'peanut~butter~n~jelly'],
]

export const singular = (w: string) => {
  if (w.length < 4 || /(ss|us)$/.test(w)) return w
  if (/ies?$/.test(w)) return w.replace(/ies?$/, 'y')
  if (/(sh|ch|x|ss|o)es$/.test(w)) return w.slice(0, -2)
  return w.replace(/s$/, '')
}
const wordsOf = (s: string) => (s.toLowerCase().replace(/[’']/g, '').match(/\d+\/\d+|[a-z0-9%]+/g) ?? []).map(singular).filter((w) => w !== 'and' && w !== 'with' && w !== 'n')

interface Indexed { food: FoodItem; head: string[]; all: Set<string> }
const cache = new WeakMap<readonly FoodItem[], Indexed[]>()
function index(foods: readonly FoodItem[]): Indexed[] {
  let x = cache.get(foods)
  if (!x) cache.set(foods, x = foods.map((food) => ({ food, head: wordsOf(food.name.split(',')[0]), all: new Set(wordsOf(`${food.name} ${food.brand}`)) })))
  return x
}

// ── Finding the food ─────────────────────────────────────────

function candidates(words: string[], s: MealSources): { food: FoodItem; score: number }[] {
  const means = MEANS[words.join(' ')]
  const used = new Map(s.usual.map((e, i) => [e.food_ref, i]))
  const out: { food: FoodItem; score: number }[] = []
  for (const [list, bias] of [[s.own, -1], [s.common, 0], [s.usda, 4]] as const) for (const { food, head, all } of index(list)) {
    const meant = means !== undefined && food.ref === `common:${means}`
    if (!meant && !words.every((w) => all.has(w))) continue
    let unlikely = 0
    const extra = head.filter((w) => !words.includes(w)).length + (head.some((w) => words.includes(w)) ? 0 : 2)
    // Nobody means the raw, dry or meatless one without saying so.
    if (food.source === 'usda') for (const w of all) if (UNLIKELY.has(w) && !words.includes(w)) unlikely += 2
    const score = unlikely + (meant ? -1.5 : extra * 2 + (all.size - words.length) * 0.2) + bias
    // Something they eat often wins, unless its name says it is a different dish.
    out.push({ food, score: used.has(food.ref) && extra <= 1 ? score - 4 : score })
  }
  return out.sort((a, b) => a.score - b.score || a.food.name.length - b.food.name.length)
}

function findFood(words: string[], s: MealSources): { food: FoodItem | null; sure: boolean; others: FoodItem[] } {
  if (words.length === 0) return { food: null, sure: false, others: [] }
  let found = candidates(words, s), exact = true
  if (found.length === 0) {
    const fewer = words.filter((w) => !LOOSE.has(w))
    if (fewer.length > 0 && fewer.length < words.length) { found = candidates(fewer, s); exact = found.length > 0 }
  }
  if (found.length === 0) return { food: null, sure: false, others: [] }
  const best = found[0]
  return { food: best.food, sure: exact && best.food.source !== 'usda' && best.score < 3, others: found.slice(1, 6).map((c) => c.food) }
}

// ── Working out the amount ───────────────────────────────────

const labelOf = (s: Serving) => {
  const m = /^(\d+(?:\/\d+)?)\s+(.*)$/.exec(s.label)
  if (!m) return { n: 1, words: wordsOf(s.label) }
  const [a, b] = m[1].split('/').map(Number)
  return { n: b ? a / b : a, words: wordsOf(m[2]) }
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.01
const grams = (n: number) => ({ serving: GRAMS, quantity: n < 10 ? Math.round(n * 10) / 10 : Math.round(n) })

function amount(food: FoodItem, quantity: number | null, unit: string | null, usual: readonly FoodEntry[]): { serving: Serving; quantity: number; sure: boolean } {
  const choices = servingChoices(food)
  const first = choices[0] ?? { label: '1 serving', grams: null }
  const known = food.base_grams !== null
  const n = quantity ?? 1
  if (unit && known && WEIGHTS[unit]) return { ...grams(n * WEIGHTS[unit]), sure: true }

  const labels = choices.filter((c) => c.label !== 'g').map((c) => ({ c, ...labelOf(c) }))
  /** a serving that says exactly this, then a single one to multiply, then a pack to divide */
  const fit = (list: typeof labels) => {
    const exact = list.find((l) => near(l.n, n)), single = list.find((l) => near(l.n, 1))
    if (exact) return { serving: exact.c, quantity: 1 }
    if (single) return { serving: single.c, quantity: Math.round(n * 100) / 100 }
    return list[0]?.c.grams != null ? grams((list[0].c.grams / list[0].n) * n) : null
  }
  if (unit && VOLUMES[unit]) {
    const same = fit(labels.filter((l) => l.words.some((w) => VOLUMES[w] === VOLUMES[unit])))
    if (same) return { ...same, sure: true }
    const other = labels.find((l) => l.c.grams !== null && l.words.some((w) => VOLUMES[w]))
    if (other) return { ...grams((other.c.grams! / other.n / VOLUMES[other.words.find((w) => VOLUMES[w])!]) * VOLUMES[unit] * n), sure: true }
  } else if (unit) {
    const same = fit(labels.filter((l) => l.words.includes(unit)))
    if (same) return { ...same, sure: true }
    const sized = labels.filter((l) => l.c.grams !== null).sort((a, b) => a.c.grams! - b.c.grams!)
    const size = unit === 'handful' || unit === 'small' ? sized[0] : unit === 'large' ? sized.at(-1) : undefined
    if (size) return { serving: size.c, quantity: n, sure: false }
  }
  if (quantity === null && !unit) {
    const last = usual.find((e) => e.food_ref === food.ref)
    const serving = last && choices.find((c) => c.label === last.serving_label)
    if (serving) return { serving, quantity: last.quantity, sure: false }
  }
  if (!unit || unit === 'serving' || unit === 'piece') {
    // "two eggs" or "a banana": something you can count
    const measured = (l: (typeof labels)[number]) => l.words.some((w) => WEIGHTS[w] || VOLUMES[w])
    const one = fit(labels.filter((l) => !measured(l)))
    if (one) return { ...one, sure: quantity !== null }
    if (!known) return { serving: first, quantity: n, sure: quantity !== null }
    // "two coffees"
    if (quantity !== null && labels.length > 0 && food.search.includes('drink')) return { serving: labels[0].c, quantity: n, sure: true }
  }
  if (food.source === 'usda') return { ...grams(100), sure: false }
  return { serving: first, quantity: first.label === 'g' ? 100 * n : n, sure: false }
}

// ── Reading the text ───────────────────────────────────────────

const number = (t: string): number | null => {
  if (t in NUMBERS) return NUMBERS[t]
  const f = /^(\d+)\/(\d+)$/.exec(t)
  if (f) return ['2', '3', '4', '8'].includes(f[2]) && Number(f[1]) < Number(f[2]) ? Number(f[1]) / Number(f[2]) : null // not "93/7" beef
  return /^(\d+\.?\d*|\.\d+)$/.test(t) && Number(t) > 0 && Number(t) <= 10_000 ? Number(t) : null
}
const unitOf = (t: string | undefined): string | null => {
  if (!t) return null
  const u = singular(t.replace(/\.$/, '')).replace(/^(tb|tbs|tblsp)$/, 'tbsp').replace(/^ozs?$/, 'oz').replace(/^lbs$/, 'lb').replace(/^glas$/, 'glass')
  return WEIGHTS[u] || VOLUMES[u] || COUNTS.has(u) ? u : null
}

export function mealNamed(text: string): Meal | null {
  const m = /\b(?:for|at)\s+(?:my\s+)?(breakfast|lunch|dinner|supper|a snack|snack)\b|^\s*(breakfast|lunch|dinner|supper|snack)\s*(?::|was\b)/i.exec(text)
  const w = (m?.[1] ?? m?.[2])?.toLowerCase().replace('a ', '')
  return !w ? null : w === 'supper' ? 'dinner' : (w as Meal)
}

interface Part { said: string; quantity: number | null; unit: string | null; words: string[] }

export function splitMeal(text: string, names: readonly string[] = []): Part[] {
  let t = ` ${text.toLowerCase().replace(/[’]/g, "'")} `
    .replace(/\b(for|at)\s+(my\s+)?(breakfast|lunch|dinner|supper|a snack|snack)\b/g, ' , ').replace(/^\s*(breakfast|lunch|dinner|supper|snack)\s*(:|was\b)/, ' ')
  for (const [re, as] of TOGETHER) t = t.replace(re, as)
  // Own foods named "Chicken and rice" stay whole too.
  for (const name of names) {
    const n = name.toLowerCase()
    if (/ (and|with) |[,&]/.test(n) && t.includes(n)) t = t.replaceAll(n, n.replace(/,\s*/g, '~').replace(/ (and|with|&) /g, '~n~').replace(/[\s&]+/g, '~'))
  }
  t = t.replace(/\b(\w+) percent\b/g, (all, w: string) => (number(w) ? `${number(w)}%` : all))
    .replace(/(\d)([½¼¾⅓⅔])/g, (_, a: string, b: string) => String(Number(a) + NUMBERS[b]))
    .replace(/\b([\d.]+|[a-z]+) and (a|one) (half|quarter)\b/g, (all, w: string, _a, h: string) => (number(w) ? String(number(w)! + NUMBERS[h]) : all))
    .replace(/\b([\d.]+|[a-z]+) (cups?|tbsp|tsp|tablespoons?|teaspoons?|scoops?) and (?:a|one) half\b/g, (all, w: string, u: string) => (number(w) ? `${number(w)! + 0.5} ${u}` : all))
    .replace(/(\d+) (\d+\/\d+)/g, (all, a: string, b: string) => (number(b) ? String(Number(a) + number(b)!) : all))
    .replace(/(\d+(?:\.\d+)?)\s*(?:-|–|to|or)\s*(\d+(?:\.\d+)?)(?![\d/%])/g, (_, a: string, b: string) => String((Number(a) + Number(b)) / 2))
    .replace(/\b(half|quarter) (a|an|of a|of an)\b/g, '$1').replace(/\b(a|an) (half|quarter|couple|few|dozen)\b/g, '$2').replace(/\bhalf dozen\b/g, '6')
    .replace(/\bfl(uid)?\.? (oz|ounces?)\b/g, 'oz').replace(/(\d)(g|gm|kg|oz|lbs?|ml|tbsp|tsp|cups?|x)\b/g, '$1 $2')

  const parts: Part[] = []
  for (const chunk of t.split(/[,;\n+&]|\.\s|\b(?:and|with|plus|then|also|on)\b/)) {
    if (/^\s*(no|without|not|minus|hold the)\b/.test(chunk)) continue
    const tokens = chunk.replace(/\b(no|without) \w+/g, ' ').match(/[½¼¾⅓⅔]|\d+\/\d+|\d+(?:\.\d+)?%?|[a-z][a-z'%~-]*/g) ?? []
    let p: Part = { said: '', quantity: null, unit: null, words: [] }
    const done = () => { if (p.words.length > 0) parts.push(p); p = { said: '', quantity: null, unit: null, words: [] } }
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i], n = number(tok)
      if (n !== null) {
        const next = unitOf(tokens[i + 1])
        const last = i + (next ? 2 : 1) >= tokens.length
        // "chicken 6 oz" puts the amount last. Otherwise a number starts the next food, since dictation leaves commas out.
        if (p.words.length > 0 && !(last && next && p.quantity === null)) done()
        p.quantity = p.words.length === 0 && p.quantity !== null ? p.quantity * n : n
        p.said += ` ${tok}`
        if (next) { p.unit = next; p.said += ` ${tokens[++i]}` }
        continue
      }
      const w = singular(tok.replace(/'/g, ''))
      p.said += ` ${tok.replaceAll('~n~', ' and ').replaceAll('~', ' ')}`
      const unit = unitOf(tok)
      if (unit && p.words.length === 0 && !FOOD_WORDS.has(unit)) { p.unit ??= unit; continue }
      if (/[a-z%/]/.test(w) && !FILLER.has(tok) && !FILLER.has(w)) p.words.push(...(w.includes('~') || w.includes('-') ? wordsOf(w.replace(/[~-]/g, ' ')) : [w]))
    }
    done()
  }
  const filler = new RegExp(`^(${[...FILLER].join('|')})\\s+`)
  return parts.map((x) => { let said = x.said.trim(); while (filler.test(said)) said = said.replace(filler, ''); return { ...x, said } })
}

export function readMeal(text: string, s: MealSources): MealItem[] {
  const names = [...s.own.map((f) => f.name), ...s.usual.map((e) => e.name)]
  return splitMeal(text.slice(0, 600), names).slice(0, 20).map((p) => {
    const { food, sure, others } = findFood(p.words, s)
    if (!food) return { said: p.said, food: null, serving: GRAMS, quantity: 0, check: 'food', others }
    const a = amount(food, p.quantity, p.unit, s.usual)
    return { said: p.said, food, serving: a.serving, quantity: a.quantity, check: !sure ? 'food' : a.sure ? null : 'amount', others }
  })
}
