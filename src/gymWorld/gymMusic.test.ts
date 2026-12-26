import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGymMusic, isLocal, TRACK } from './gymMusic'

class Sound extends EventTarget {
  loop = false
  playing = false
  play = vi.fn(async () => { this.playing = true })
  pause = vi.fn(() => { this.playing = false })
}
let sound: Sound, page: EventTarget & { visibilityState: string }, win: EventTarget & { location: { hash: string } }
beforeEach(() => {
  sound = new Sound()
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  win = Object.assign(new EventTarget(), { location: { hash: '#/gym' } })
  vi.stubGlobal('document', page); vi.stubGlobal('window', win)
})
afterEach(() => vi.unstubAllGlobals())
const make = (track: string | null = '/assets/track.mp3') => createGymMusic(track, () => sound as never)

describe('gym music', () => {
  it('ships with an empty slot, and an empty slot never plays', async () => {
    expect(TRACK).toBeNull()
    const m = make(null)
    await m.start()
    expect(m.get()).toBe('empty')
    expect(sound.play).not.toHaveBeenCalled()
  })
  it('refuses anything that is not a file of the app', () => {
    for (const bad of ['https://x.com/a.mp3', '//x.com/a.mp3', 'blob:abc', 'data:text/html,x']) expect(isLocal(bad)).toBe(false)
    for (const ok of ['/assets/a.mp3', './a.mp3', 'data:audio/mp3;base64,AA']) expect(isLocal(ok)).toBe(true)
    expect(make('https://x.com/a.mp3').get()).toBe('empty')
  })
  it('is silent until it is turned on', () => {
    make()
    expect(sound.play).not.toHaveBeenCalled()
  })
  it('stops when hidden, on leaving the page and on leaving My Gym, and never comes back by itself', async () => {
    const ways: (() => void)[] = [
      () => { page.visibilityState = 'hidden'; page.dispatchEvent(new Event('visibilitychange')) },
      () => win.dispatchEvent(new Event('pagehide')),
      () => { win.location.hash = '#/food'; win.dispatchEvent(new Event('hashchange')) },
    ]
    for (const leave of ways) {
      sound = new Sound(); page.visibilityState = 'visible'; win.location.hash = '#/gym'
      const m = make()
      await m.start()
      expect(sound.playing).toBe(true)
      leave()
      expect([sound.playing, m.get()]).toEqual([false, 'off'])
      page.visibilityState = 'visible'; page.dispatchEvent(new Event('visibilitychange'))
      win.location.hash = '#/gym'; win.dispatchEvent(new Event('hashchange'))
      expect(sound.play).toHaveBeenCalledTimes(1)
    }
  })
  it('keeps playing between My Gym pages', async () => {
    const m = make()
    await m.start()
    win.location.hash = '#/gym/station/bench-press'; win.dispatchEvent(new Event('hashchange'))
    expect(m.get()).toBe('on')
  })
  it('turns off when something else pauses it, or when it cannot play', async () => {
    const m = make()
    await m.start()
    sound.dispatchEvent(new Event('pause'))
    expect(m.get()).toBe('off')
    sound.play.mockRejectedValueOnce(new Error('blocked'))
    await m.start()
    expect(m.get()).toBe('off')
  })
  it('gets a new sound after one that failed to load', async () => {
    const broken = sound, m = make()
    await m.start()
    broken.dispatchEvent(new Event('error'))
    expect(m.get()).toBe('off')
    sound = new Sound()
    await m.start()
    expect([sound.playing, m.get()]).toEqual([true, 'on'])
  })
})
