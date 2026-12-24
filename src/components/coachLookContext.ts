import { createContext, useContext } from 'react'
import type { CoachLook } from '../db/types'

/** The look every coach picture uses. Provided once, in App. null while the saved one loads. */
export const CoachLookContext = createContext<CoachLook | null>(null)
export const useCoachLook = () => useContext(CoachLookContext)
