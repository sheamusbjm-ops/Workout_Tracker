// Music for My Gym. Off until someone taps it on, never started again by itself, and gone the moment My Gym is.

/**
 * The one local audio slot. EMPTY until there is a verified track: put the file in src/assets and import it here.
 * Safari asks for audio in pieces, and the service worker answers from its cache in one: keep the track out of its
 * file list, or add workbox's range support, before a track goes live.
 */
export const TRACK: string | null = import.meta.env.VITE_STATIONS_TRACK || null

export type MusicState = 'empty' | 'off' | 'on'
type Sound = Pick<HTMLAudioElement, 'play' | 'pause' | 'addEventListener'> & { loop: boolean }

const IN_GYM = /^#\/gym(\/|$)/
/** Only files that ship with the app: no streams from anywhere else. */
export const isLocal = (track: string) => !/^([a-z][a-z\d+.-]*:|\/\/)/i.test(track) || track.startsWith('data:audio/')

export function createGymMusic(track: string | null, make: (src: string) => Sound = (src) => new Audio(src)) {
  const src = track && isLocal(track) ? track : null
  let state: MusicState = src ? 'off' : 'empty'
  let sound: Sound | null = null
  const listeners = new Set<() => void>()
  const set = (next: MusicState) => { if (state !== next) { state = next; listeners.forEach((l) => l()) } }

  const onHide = () => { if (document.visibilityState === 'hidden') stop() }
  const onRoute = () => { if (!IN_GYM.test(window.location.hash)) stop() }
  function watch(on: boolean) {
    const change = on ? 'addEventListener' : 'removeEventListener'
    document[change]('visibilitychange', onHide)
    window[change]('pagehide', stop)
    window[change]('hashchange', onRoute)
  }

  function stop() {
    if (state !== 'on') return
    watch(false)
    set('off')
    sound?.pause()
  }
  /** Call only from a tap. */
  async function start() {
    if (state !== 'off') return
    if (!sound) {
      sound = make(src!)
      sound.loop = true
      // A phone call, another app's sound or unplugged headphones pause it from outside: it stays off until the next tap.
      sound.addEventListener('pause', stop)
      // A sound that failed to load never recovers, so the next tap gets a new one.
      sound.addEventListener('error', () => { stop(); sound = null })
    }
    set('on')
    watch(true)
    try { await sound.play() } catch { stop() }
  }
  return {
    start, stop,
    get: () => state,
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
  }
}

export const gymMusic = createGymMusic(TRACK)
