// AI chat through SHEA's own small server (server/coach), which calls Cloudflare Workers AI.
// The built-in rules still do the numbers and the routine changes; the AI does the talking.
import { EngineError, type CoachEngine, type CoachTurn } from './coachEngine'
import { chatSnapshot } from './coachData'
import { coachFacts } from './coachFacts'
import { ruleReply } from './coachRules'

const HISTORY = 12
// The server gives up after two tries of 7 seconds; then the built-in coach steps in.
const TIMEOUT_MS = 16_000

/** The app shows plain text, so drop any Markdown the model adds. */
export function plainText(t: string): string {
  return t.replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[*-]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n').trim()
}

/** Last few turns, starting with the user, as the model expects. */
export function trimHistory(history: readonly CoachTurn[]): CoachTurn[] {
  const h = history.slice(-HISTORY).map((t) => ({ role: t.role, text: t.text.slice(0, t.role === 'user' ? 1000 : 700) }))
  while (h.length > 0 && h[0].role !== 'user') h.shift()
  return h
}

export function aiEngine(url: string, fetcher: typeof fetch = (...a) => fetch(...a)): CoachEngine {
  return {
    id: 'ai',
    async reply(request) {
      // Imported health data never leaves the phone, whatever the caller passed in.
      const r = { ...request, snapshot: chatSnapshot(request.snapshot) }
      const rules = ruleReply(r)
      let res: Response
      try {
        res = await fetcher(url, {
          method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS),
          body: JSON.stringify({ message: r.text.slice(0, 1000), history: trimHistory(r.history), facts: coachFacts(r.snapshot, rules, r.text, r.history.findLast((t) => t.role === 'user')?.text) }),
        })
      } catch {
        throw new EngineError(globalThis.navigator?.onLine === false ? 'offline' : 'error')
      }
      if (res.status === 429) {
        // "busy" is the server slowing down fast senders, not the day's allowance
        const why = await res.json().catch(() => null) as { error?: unknown } | null
        throw new EngineError(why?.error === 'busy' ? 'error' : 'limit')
      }
      if (!res.ok) throw new EngineError('error')
      const data = await res.json().catch(() => null) as { reply?: unknown } | null
      const text = typeof data?.reply === 'string' ? plainText(data.reply) : ''
      if (!text) throw new EngineError('error')
      return { ...rules, text, chips: rules.topic ? rules.chips.filter((c) => c !== 'Yes' && c !== 'No') : [] }
    },
  }
}
