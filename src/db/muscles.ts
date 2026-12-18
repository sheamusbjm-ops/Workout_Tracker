export const MUSCLES = [
  'chest', 'lats', 'upper_back', 'traps', 'front_delts', 'side_delts', 'rear_delts',
  'biceps', 'triceps', 'forearms', 'abs', 'obliques', 'lower_back',
  'quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves',
] as const
export type Muscle = (typeof MUSCLES)[number]

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Chest', lats: 'Lats', upper_back: 'Upper back', traps: 'Traps',
  front_delts: 'Front delts', side_delts: 'Side delts', rear_delts: 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques',
  lower_back: 'Lower back', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes',
  adductors: 'Adductors', abductors: 'Abductors', calves: 'Calves',
}

export const LOWER_BODY: ReadonlySet<string> = new Set<Muscle>([
  'quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves',
])
