import { useRef, useState } from 'react'

export type Exchange = { id: number; question: string; startedAt: number } & (
  | { status: 'pending' }
  | { status: 'done'; reply: string; seconds: number }
  | { status: 'error'; error: string }
)

const TIMEOUT_MS = 120_000

async function postChat(message: string, signal: AbortSignal) {
  const response = await fetch('/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal,
  })
  if (!response.ok) throw new Error(`The server returned error ${response.status}.`)
  const data = (await response.json()) as { reply?: unknown; seconds?: unknown }
  if (typeof data.reply !== 'string' || typeof data.seconds !== 'number') throw new Error('The server sent an unexpected response.')
  return { reply: data.reply, seconds: data.seconds }
}

export function useChat() {
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const request = useRef<AbortController | null>(null)
  const nextId = useRef(0)

  async function run(id: number, question: string) {
    const controller = new AbortController()
    request.current = controller
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    const base = { id, question, startedAt: Date.now() }
    const update = (next: Exchange) => setExchanges((list) => list.map((item) => (item.id === id ? next : item)))
    update({ ...base, status: 'pending' })
    try {
      update({ ...base, status: 'done', ...(await postChat(question, controller.signal)) })
    } catch (error) {
      const message = controller.signal.aborted
        ? 'No reply after 2 minutes.'
        : error instanceof TypeError
          ? 'Could not reach the server.'
          : error instanceof Error ? error.message : 'Something went wrong.'
      update({ ...base, status: 'error', error: message })
    } finally {
      clearTimeout(timer)
      if (request.current === controller) request.current = null
    }
  }

  return {
    exchanges,
    busy: exchanges.some((item) => item.status === 'pending'),
    ask(text: string) {
      const question = text.trim()
      if (!question || request.current) return false
      const id = nextId.current++
      setExchanges((list) => [...list, { id, question, startedAt: Date.now(), status: 'pending' }])
      void run(id, question)
      return true
    },
    retry(id: number) {
      const item = exchanges.find((entry) => entry.id === id)
      if (item && !request.current) void run(id, item.question)
    },
    reset() {
      request.current?.abort()
      request.current = null
      setExchanges([])
    },
  }
}

export type Chat = ReturnType<typeof useChat>
