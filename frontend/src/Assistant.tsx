import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { Chat } from './useChat'

const topics = {
  'Flight status': ['DL456 status', 'What is the status of SQ421?'],
  Refunds: ['Will I get a refund for BK9876?', 'Can I get a refund if the airline cancels my flight?'],
  Baggage: ['What is the baggage allowance in economy?', 'How much does extra baggage cost?'],
  'Check-in': ['When does web check-in open?', 'When do counters close for international flights?'],
  Hotels: ['Can I cancel my hotel booking for free?', 'What time is hotel check-in?'],
  'Holiday packages': ['I want to cancel my holiday package 20 days before travel', 'How much advance confirms a holiday package?'],
} as const
type Topic = keyof typeof topics

function Waiting({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <p>
      <span aria-hidden className="mr-2">{[0, 1, 2].map((i) => <span key={i} className="dot inline-block" style={{ animationDelay: `${i * 0.2}s` }}>●</span>)}</span>
      Writing a reply
      <span aria-hidden>, {Math.max(0, Math.floor((now - since) / 1000))}s</span>
      <span className="block text-sm text-muted">Replies usually take 5 to 10 seconds.</span>
    </p>
  )
}

export function Assistant({ chat }: { chat: Chat }) {
  const [draft, setDraft] = useState('')
  const [topic, setTopic] = useState<Topic>('Flight status')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [chat.exchanges])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (chat.ask(draft)) setDraft('')
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
  }

  return (
    <div className="wrap flex h-[calc(100dvh-8rem)] min-h-[32rem] flex-col gap-4 py-4 sm:h-[calc(100dvh-4.5rem)] md:flex-row">
      <h1 className="sr-only">Assistant</h1>
      <aside className="flex min-w-0 shrink-0 items-center gap-2 md:w-52 md:flex-col md:items-stretch">
        <button type="button" className="btn shrink-0 !py-2 md:mb-4" onClick={() => { chat.reset(); setDraft(''); input.current?.focus() }}>New chat</button>
        <div role="group" aria-label="Topics" className="flex min-w-0 gap-2 overflow-x-auto p-1 md:flex-col">
        {(Object.keys(topics) as Topic[]).map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={name === topic} onClick={() => setTopic(name)}>{name}</button>
        ))}
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-xl border border-line bg-surface">
        <div ref={log} role="log" aria-label="Conversation" tabIndex={0} className="flex-1 space-y-4 overflow-y-auto p-4">
          {chat.exchanges.length === 0 && (
            <div className="mx-auto max-w-md py-8 text-center">
              <h2>How can I help with your trip?</h2>
              <p className="mt-3 text-muted">Pick a topic and a suggested question, or type your own. Each message is answered on its own, so put all the details in one message.</p>
            </div>
          )}
          {chat.exchanges.map((item) => (
            <div key={item.id} className="space-y-3">
              <p className="enter ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-night px-4 py-3 whitespace-pre-wrap text-white [overflow-wrap:anywhere] dark:bg-link dark:text-night">
                <span className="sr-only">You: </span>{item.question}
              </p>
              <div className={`enter w-fit max-w-[85%] rounded-2xl rounded-bl-sm border px-4 py-3 [overflow-wrap:anywhere] ${item.status === 'error' ? 'border-red-600' : 'border-line bg-bg'}`}>
                <span className="sr-only">TravelMate AI: </span>
                {item.status === 'pending' && (item.partial
                  ? <p className="whitespace-pre-wrap">{item.partial}<span aria-hidden className="dot ml-1 inline-block">▍</span></p>
                  : <Waiting since={item.startedAt} />)}
                {item.status === 'done' && (
                  <>
                    <p className="whitespace-pre-wrap">{item.reply || 'The assistant sent an empty reply.'}</p>
                    <p className="mt-1 text-sm text-muted">Answered in {item.seconds}s</p>
                  </>
                )}
                {item.status === 'error' && (
                  <>
                    <p>{item.error}</p>
                    <button type="button" className="chip mt-2" disabled={chat.busy} onClick={() => chat.retry(item.id)}>Retry</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-line p-3">
          <div aria-label="Suggested questions" role="group" className="flex gap-2 overflow-x-auto p-1">
            {topics[topic].map((question) => (
              <button key={question} type="button" className="chip max-w-[18rem]" disabled={chat.busy} onClick={() => chat.ask(question)}>{question}</button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-2 flex items-end gap-2">
            <label htmlFor="message" className="sr-only">Your message</label>
            <textarea id="message" ref={input} rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={keyDown} placeholder="Type your question" className="min-w-0 flex-1 resize-none rounded-md border border-line bg-bg px-3 py-2" />
            <button type="submit" className="btn" disabled={chat.busy || !draft.trim()}>Send</button>
          </form>
        </div>
      </section>
    </div>
  )
}
