import { describe, expect, it } from 'vitest'
import { exerciseIcon } from './exerciseIcon'

describe('exerciseIcon', () => {
  it.each([
    ['Lat Pulldown (Cable)', 'pulldown'],
    ['Rope Straight Arm Pulldown', 'pulldown'],
    ['Lateral Raise (Cable)', 'raise'],
    ['Seated Lateral Raise (Dumbbell)', 'raise'],
    ['Butterfly (Pec Deck)', 'fly'],
    ['Incline Bench Press (Smith Machine)', 'incline'],
    ['Shoulder Press (Dumbbell)', 'press'],
    ['Overhead Press (Smith Machine)', 'press'],
    ['Overhead Triceps Extension (Cable)', 'triceps'],
    ['Single Arm Triceps Pushdown (Cable)', 'triceps'],
    ['Tricep Pushdown (V Bar)', 'triceps'],
    ['JM Press (Barbell)', 'triceps'],
    ['Hack Squat (Machine)', 'squat'],
    ['Leg Press (Machine)', 'squat'],
    ['Hammer Curl (Cable)', 'curl'],
    ['Preacher Curl (Barbell)', 'curl'],
    ['Reverse Curl (Cable)', 'curl'],
    ['kelso shrug (dumbbell)', 'shrug'],
    ['Crunch (Machine)', 'crunch'],
    ['Seated Cable Row - V Grip (Cable)', 'row'],
    ['Chest Supported T Bar Row', 'row'],
    ['Seated Leg Curl (Machine)', 'legcurl'],
    ['Lying Leg Curl (Machine)', 'legcurl'],
    ['Leg Extension (Machine)', 'legext'],
    ['Romanian Deadlift (Barbell)', 'hinge'],
  ])('%s → %s', (name, key) => expect(exerciseIcon(name)).toBe(key))

  it('leaves lifts outside the regular rotation without an icon', () => {
    expect(exerciseIcon('Bulgarian Split Squat')).toBeNull()
    expect(exerciseIcon('Face Pull')).toBeNull()
    expect(exerciseIcon('Throwing')).toBeNull()
    expect(exerciseIcon('African Curls')).toBeNull()
    expect(exerciseIcon('Bent Over Row (Barbell)')).toBeNull()
    expect(exerciseIcon('Overhead Press (Barbell)')).toBeNull()
  })
})
