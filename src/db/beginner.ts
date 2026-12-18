// Beginner starter program: full-body A/B alternating, fixed reps so the progression hint
// becomes linear progression (hit every rep → add weight next time).
import { db as defaultDb, nameKey, type WorkoutDB } from './db'

export const BEGINNER_SPLIT_NAME = 'Beginner full body (A/B)'

type Item = [exercise: string, sets: number, reps: number]
export const BEGINNER_DAYS: { label: string; items: Item[] }[] = [
  { label: 'Full Body A', items: [
    ['Goblet Squat', 3, 8], ['Bench Press (Dumbbell)', 3, 8], ['Lat Pulldown (Cable)', 3, 10],
    ['Romanian Deadlift (Dumbbell)', 3, 10], ['Plank', 3, 30],
  ] },
  { label: 'Full Body B', items: [
    ['Leg Press (Machine)', 3, 10], ['Overhead Press (Dumbbell)', 3, 8], ['Seated Cable Row', 3, 10],
    ['Glute Bridge', 3, 12], ['Dead Bug', 3, 10],
  ] },
]

export const FORM_NOTES: Record<string, string> = {
  'Goblet Squat': 'Hold the dumbbell at your chest. Feet shoulder-width, sit between your heels, chest up, knees track over toes. Go as deep as you can with a flat back.',
  'Bench Press (Dumbbell)': 'Shoulder blades squeezed together and down. Lower the dumbbells to mid-chest with elbows about 45° from your body, then press up.',
  'Lat Pulldown (Cable)': 'Grip just outside shoulders. Pull the bar to your upper chest by driving elbows down; don’t lean far back or yank with momentum.',
  'Romanian Deadlift (Dumbbell)': 'Soft knees, push your hips back and slide the weights down your thighs until you feel your hamstrings stretch. Keep your back flat.',
  'Plank': 'Forearms under shoulders, squeeze glutes and brace your stomach. Straight line head to heels. Log seconds as reps.',
  'Leg Press (Machine)': 'Feet hip-width in the middle of the plate. Lower until knees are near 90° without your lower back lifting off the pad. Don’t lock knees hard.',
  'Overhead Press (Dumbbell)': 'Start at shoulder height, brace your core and squeeze glutes, press straight up without arching your lower back.',
  'Seated Cable Row': 'Sit tall, pull the handle to your stomach by driving elbows back and squeezing shoulder blades. Don’t rock your torso.',
  'Glute Bridge': 'Feet flat near your glutes, push through your heels and lift hips until body is straight from knees to shoulders. Pause and squeeze at the top.',
  'Dead Bug': 'Lower back pressed to the floor. Slowly extend opposite arm and leg, return, switch sides. Each side counts as one rep.',
}

/** Create the beginner split (once) and attach form notes. Returns its split id. */
export async function ensureBeginnerProgram(db: WorkoutDB = defaultDb): Promise<number> {
  return db.transaction('rw', db.splits, db.split_days, db.split_day_exercises, db.exercises, async () => {
    const existing = await db.splits.where('name').equals(BEGINNER_SPLIT_NAME).first()
    if (existing) return existing.id
    const splitId = await db.splits.add({ name: BEGINNER_SPLIT_NAME })
    for (const [position, day] of BEGINNER_DAYS.entries()) {
      const dayId = await db.split_days.add({ split_id: splitId, position, label: day.label })
      for (const [i, [name, sets, reps]] of day.items.entries()) {
        const ex = await db.exercises.where('name_key').equals(nameKey(name)).first()
        if (!ex) continue
        if (FORM_NOTES[name] && !ex.form_notes) await db.exercises.update(ex.id, { form_notes: FORM_NOTES[name] })
        await db.split_day_exercises.add({ split_day_id: dayId, exercise_id: ex.id, position: i, target_sets: sets, rep_min: reps, rep_max: reps })
      }
    }
    return splitId
  })
}
