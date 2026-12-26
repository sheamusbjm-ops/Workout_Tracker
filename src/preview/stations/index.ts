import { lazyPage } from '../../lazyPage'

// Stations exist only in private preview builds (VITE_STATIONS_PREVIEW=1). In a normal build these are null,
// so none of the code or pictures are included.
const ON = import.meta.env.VITE_STATIONS_PREVIEW === '1'
export const StationsPanel = ON ? lazyPage(() => import('./StationsPanel').then((m) => m.StationsPanel)) : null
export const StationPage = ON ? lazyPage(() => import('./StationPage').then((m) => m.StationPage)) : null
export const GymWorld = ON ? lazyPage(() => import('./GymWorld').then((m) => m.GymWorld)) : null
