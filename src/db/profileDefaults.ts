import type { Profile, ProfileDetails } from './types'

/** Placeholder name until the coach asks. */
export const DEFAULT_NAME = 'Me'

export const EMPTY_DETAILS: ProfileDetails = {
  age: null, age_at: null, email: null, phone: null,
  sex: null, height_cm: null,
  goal: null, goal_weight: null, goal_weight_unit: null,
  experience: null, training_days: null, activity: null, equipment: null,
  injuries: null, injury_notes: '',
  diet: null, allergies: null, food_notes: '',
  player_look: null, coach_look: null, gym_room: null,
  interview_done_at: null, interview_step: null, interview_later_at: null,
}

/** Fill in fields that profiles from older versions and older backups don't have. */
export function withProfileDefaults(p: Pick<Profile, 'id' | 'name' | 'unit' | 'split_id'> & Partial<ProfileDetails>): Profile {
  return { ...EMPTY_DETAILS, ...p }
}
