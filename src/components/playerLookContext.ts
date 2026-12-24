import { createContext, useContext } from 'react'
import type { Look } from '../db/types'

/** The player's look, for every picture of them. Provided once, in App. null while the saved one loads. */
export const PlayerLookContext = createContext<Look | null>(null)
export const usePlayerLook = () => useContext(PlayerLookContext)
