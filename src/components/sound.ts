let audio: AudioContext | null = null

/** Must be called from a tap so iOS lets us play sounds. Returns the context if available. */
export function unlockAudio(): AudioContext | null {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch { /* no audio available */ }
  return audio
}

export function getAudio(): AudioContext | null {
  return audio
}

/** A short bell-like ding for a finished set. */
export function playDing() {
  const ctx = unlockAudio()
  if (!ctx) return
  const t = ctx.currentTime + 0.01
  // fundamental plus a couple of inharmonic partials gives a bell colour
  for (const [freq, level, decay] of [[1320, 0.22, 0.9], [2640, 0.08, 0.5], [3960, 0.04, 0.3]] as const) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + decay + 0.05)
  }
}
