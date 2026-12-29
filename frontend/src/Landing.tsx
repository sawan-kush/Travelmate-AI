import { useState } from 'react'
import { Link, type Navigate } from './App'
import type { Chat } from './useChat'

const routes = {
  refund: { name: 'Refund calculation', detail: 'Code reads the booking or the number of days and applies the refund rule.' },
  flight: { name: 'Flight status tool', detail: 'The model names the flight, then code looks it up in the sample data.' },
  policy: { name: 'Policy retrieval', detail: 'The two closest policy sections are passed to the model to answer from.' },
} as const

const samples: { question: string; route: keyof typeof routes }[] = [
  { question: 'Will I get a refund for BK9876?', route: 'refund' },
  { question: 'DL456 status', route: 'flight' },
  { question: 'What is the baggage allowance in economy?', route: 'policy' },
]

const xs = [70, 200, 330]

const trace = [
  ['Find the booking ID', 'BK9876'],
  ['Read the booking', 'cancelled'],
  ['Time before departure', '10 hours'],
  ['Apply the rule', '50% refund'],
] as const

const abilities = [
  ['Flight status', 'Check the sample flights DL456 and SQ421.'],
  ['Refunds', 'Work out the refund for sample booking BK9876, or for a holiday package cancelled a given number of days before travel.'],
  ['Travel policies', 'Ask about cancellations, date changes, name corrections, check-in and baggage.'],
  ['Hotels and packages', 'Ask about hotel cancellations, check-in times, payments and holiday packages.'],
] as const

const steps = [
  ['Fine-tuned model', 'Qwen2.5-1.5B-Instruct with a LoRA adapter writes replies as a travel support agent.'],
  ['Policy retrieval', 'For policy questions, the most relevant sections of the TravelMate policies are added to the prompt.'],
  ['Code-based refunds', 'Booking refunds and package cancellations are calculated by code, not generated.'],
  ['Flight status tool', 'The model produces a flight number, and code returns that flight’s status.'],
] as const

export function Landing({ chat, go }: { chat: Chat; go: Navigate }) {
  const [selected, setSelected] = useState(0)
  const active = samples[selected]!
  const keys = Object.keys(routes) as (keyof typeof routes)[]

  return (
    <>
      <section className="dots">
        <div className="wrap grid items-center gap-12 py-14 lg:grid-cols-2 lg:py-24">
          <div className="min-w-0">
            <h1>Ask about your trip. <em><span className="bg-[linear-gradient(transparent_70%,var(--color-signal)_70%,var(--color-signal)_92%,transparent_92%)] box-decoration-clone dark:bg-none dark:text-signal">See the route it takes.</span></em></h1>
            <p className="mt-6 max-w-prose text-lg text-muted">TravelMate AI answers questions about flights, refunds, hotels and holiday packages. It is a demo that runs on sample data.</p>
            <Link to="/assistant" go={go} className="btn mt-8">Open the chat</Link>
          </div>

          <div className="card min-w-0 !p-4 sm:!p-6">
            <p className="font-bold">How a question is handled</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {samples.map((sample, index) => (
                <button key={sample.question} type="button" className="chip" aria-pressed={index === selected} onClick={() => setSelected(index)}>{sample.question}</button>
              ))}
            </div>
            <div className="dots mt-4 rounded-2xl border border-line py-4 text-center text-xs sm:text-sm">
              <span className="inline-block rounded-xl bg-night px-4 py-2 font-semibold text-white">Your question</span>
              <svg aria-hidden viewBox="0 0 400 60" preserveAspectRatio="none" className="block h-14 w-full">
                {xs.map((x, i) => {
                  const on = keys[i] === active.route
                  return <path key={x} d={`M200 0C200 35 ${x} 25 ${x} 60`} fill="none" strokeWidth={on ? 3 : 1.5} strokeDasharray={on ? '8 4' : undefined} className={on ? 'flow stroke-link' : 'stroke-line'} />
                })}
              </svg>
              <ul className="grid grid-cols-3 gap-2 px-2">
                {keys.map((key) => (
                  <li key={key} aria-current={key === active.route ? 'true' : undefined} className={`route flex items-center justify-center rounded-xl border p-2 font-semibold ${key === active.route ? '-translate-y-1 border-night bg-signal text-night' : 'border-line bg-surface text-muted'}`}>{routes[key].name}</li>
                ))}
              </ul>
            </div>
            <p aria-live="polite" className="mt-3 min-h-16 text-sm text-muted">{routes[active.route].detail} This is an illustration, not a live reply.</p>
            <button type="button" className="font-semibold text-link underline underline-offset-4" onClick={() => { chat.ask(active.question); go('/assistant') }}>Ask this in the chat</button>
          </div>
        </div>
      </section>

      <section className="wrap py-20">
        <h2 className="text-center">What you can ask, <em>in one place.</em></h2>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {abilities.map(([name, text]) => (
            <li key={name} className="card !shadow-none">
              <h3 className="text-xl">{name}</h3>
              <p className="mt-2 text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="dark dots bg-bg py-20 text-ink">
        <div className="wrap grid items-center gap-10 lg:grid-cols-2">
          <h2>Refunds are worked out by code, <em>not guessed.</em></h2>
          <div className="card min-w-0">
            <p className="rounded-xl bg-bg p-4">“Will I get a refund for BK9876?”</p>
            <ol className="mt-3 space-y-2">
              {trace.map(([step, result]) => (
                <li key={step} className="flex justify-between gap-4 rounded-xl border border-line px-4 py-3 text-sm"><span>{step}</span><span className="text-signal">{result}</span></li>
              ))}
            </ol>
            <p className="mt-4">Booking BK9876 qualifies for a 50% refund to your original payment method. Refunds take 7 business days.</p>
            <p className="mt-2 text-sm text-muted">Worked example on sample data.</p>
          </div>
        </div>
      </section>

      <section className="wrap py-20">
        <h2>How it works, <em>part by part.</em></h2>
        <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {steps.map(([name, text]) => (
            <li key={name} className="border-t border-ink pt-4">
              <h3 className="text-xl">{name}</h3>
              <p className="mt-2 text-muted">{text}</p>
            </li>
          ))}
        </ul>
        <div className="relative mt-16 overflow-hidden rounded-3xl border border-night bg-signal p-8 text-night sm:p-14">
          <span aria-hidden className="absolute -right-20 -bottom-40 size-96 rounded-full border-[3rem] border-night/5" />
          <h2>Your next travel question <em>is one message away.</em></h2>
          <Link to="/assistant" go={go} className="btn relative mt-8 dark:!bg-night dark:!text-white">Open the chat</Link>
        </div>
      </section>
    </>
  )
}
