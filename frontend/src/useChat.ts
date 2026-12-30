import { useRef, useState } from 'react'

export type Exchange = { id: number; question: string; startedAt: number } & (
  | { status: 'pending'; partial?: string }
  | { status: 'done'; reply: string; seconds: number }
  | { status: 'error'; error: string }
)

const TIMEOUT_MS = 120_000

async function postChat(message: string, signal: AbortSignal, onText: (text: string) => void) {
  const response = await fetch('/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal,
  })
  if (!response.ok || !response.body) throw new Error(`The server returned error ${response.status}.`)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let reply = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) throw new Error('The reply was cut off.')
    const lines = (buffer + value).split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const event = JSON.parse(line) as { token?: string; seconds?: number; error?: string }
      if (event.error) throw new Error(event.error)
      if (event.token) onText((reply += event.token))
      if (typeof event.seconds === 'number') return { reply: reply.trim(), seconds: event.seconds }
    }
  }
}

export function useChat() {
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const request = useRef<AbortController | null>(null)
  const nextId = useRef(0)

  async function run(id: number, question: string) {
    const controller = new AbortController()
    request.current = controller
    let timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    const base = { id, question, startedAt: Date.now() }
    const update = (next: Exchange) => setExchanges((list) => list.map((item) => (item.id === id ? next : item)))
    update({ ...base, status: 'pending' })
    try {
      const result = await postChat(question, controller.signal, (partial) => {
        clearTimeout(timer)
        timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
        update({ ...base, status: 'pending', partial })
      })
      update({ ...base, status: 'done', ...result })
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
