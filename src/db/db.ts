import Dexie, { type EntityTable } from 'dexie'
import type { GymEntry, HealthDayRow } from './types'
import type {
  BodyWeight, CoachChange, CoachMessage, CoachWeek, Exercise, Food, FoodEntry, NutritionTarget, WorkoutReview, Profile, Setting, Split, SplitDay, SplitDayExercise,
  Workout, WorkoutExercise, WorkoutSet,
} from './types'
import { letGoWhenLeaving } from './letGo'
import { withProfileDefaults } from './profileDefaults'

export class WorkoutDB extends Dexie {
  profiles!: EntityTable<Profile, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  splits!: EntityTable<Split, 'id'>
  split_days!: EntityTable<SplitDay, 'id'>
  split_day_exercises!: EntityTable<SplitDayExercise, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  workout_exercises!: EntityTable<WorkoutExercise, 'id'>
  sets!: EntityTable<WorkoutSet, 'id'>
  settings!: EntityTable<Setting, 'key'>
  body_weights!: EntityTable<BodyWeight, 'id'>
  workout_reviews!: EntityTable<WorkoutReview, 'workout_id'>
  foods!: EntityTable<Food, 'id'>
  food_entries!: EntityTable<FoodEntry, 'id'>
  nutrition_targets!: EntityTable<NutritionTarget, 'id'>
  coach_messages!: EntityTable<CoachMessage, 'id'>
  coach_changes!: EntityTable<CoachChange, 'id'>
  coach_weeks!: EntityTable<CoachWeek, 'id'>
  health_days!: EntityTable<HealthDayRow, 'id'>
  gym_entries!: EntityTable<GymEntry, 'id'>

  constructor(name = 'workout-tracker') {
    super(name)
    this.version(1).stores({
      profiles: '++id, name',
      exercises: '++id, &name_key, primary_muscle, is_custom',
      splits: '++id, name',
      split_days: '++id, split_id, [split_id+position]',
      split_day_exercises: '++id, split_day_id, exercise_id, [split_day_id+position]',
      workouts: '++id, profile_id, split_day_id, started_at, ended_at, &source_key, [profile_id+started_at]',
      workout_exercises: '++id, workout_id, exercise_id, [workout_id+position]',
      sets: '++id, workout_exercise_id, [workout_exercise_id+set_index]',
      settings: '&key',
    })
    // v2: bodyweight log
    this.version(2).stores({
      body_weights: '++id, profile_id, &[profile_id+date]',
    })
    // v3: post-workout check-ins for the coach
    this.version(3).stores({
      workout_reviews: '&workout_id, profile_id, created_at',
    })
    // v4: one user per app, with the details the coach asks for. Only adds fields; nothing is removed.
    this.version(4).stores({}).upgrade((tx) =>
      tx.table('profiles').toCollection().modify((p, ref) => { ref.value = withProfileDefaults(p) }))
    // v5: food log and daily targets (v4 is the personal profile)
    this.version(5).stores({
      foods: '++id, name_key, barcode',
      food_entries: '++id, profile_id, [profile_id+day]',
      nutrition_targets: '++id, profile_id, &[profile_id+from_day]',
    })
    // v6: coach conversation, suggested routine changes, weekly summaries opened
    this.version(6).stores({
      coach_messages: '++id, profile_id',
      coach_changes: '++id, profile_id, [profile_id+week_start]',
      coach_weeks: '++id, &[profile_id+week_start]',
    })
    // v7: daily numbers imported from Apple Health
    this.version(7).stores({
      health_days: '++id, profile_id, &[profile_id+day]',
    })
    // v8: My Gym coins and equipment. A new table only; training data is untouched.
    this.version(8).stores({
      gym_entries: '++id, profile_id, &[profile_id+key]',
    })

    // source_key is unique. Safari (every iPhone browser and the iPhone app) counts null as a value and refuses the
    // second one, so a second workout could not be started. A missing field is fine everywhere: never store null.
    // This covers every way in, restored backups included.
    this.workouts.hook('creating', (_key, w) => { if (w.source_key == null) delete w.source_key })
  }
}

export const db = new WorkoutDB()
letGoWhenLeaving(db)

export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}
