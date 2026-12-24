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

function tone(ctx: AudioContext, freq: number, level: number, decay: number, to = freq) {
  const t = ctx.currentTime + 0.005
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + decay)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + decay + 0.02)
}

function burst(ctx: AudioContext, freq: number, level: number, length: number, q = 1) {
  const n = Math.ceil(ctx.sampleRate * length)
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = freq
  filter.Q.value = q
  gain.gain.value = level
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start()
}

/** The plate moving along the bar. Silent until iOS allows sound: never queue ticks for later. */
export function playTick() {
  if (audio?.state === 'running') burst(audio, 3200, 0.1, 0.018, 3)
}

/** A plate hitting the stack. false = sound isn't allowed yet (iOS allows it only once a finger lifts). */
export function playClank(): boolean {
  const ctx = unlockAudio()
  if (ctx?.state !== 'running') return false
  tone(ctx, 150, 0.5, 0.16, 62)
  burst(ctx, 2600, 0.5, 0.05)
  // Partials that don't line up are what makes it iron and not a bell.
  for (const [freq, level, decay] of [[412, 0.16, 0.5], [1087, 0.13, 0.75], [1733, 0.09, 0.6], [2891, 0.05, 0.4], [4120, 0.03, 0.25]] as const) tone(ctx, freq, level, decay)
  return true
}
