import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { Assistant } from './Assistant'
import { Evaluation } from './Evaluation'
import { Landing } from './Landing'
import { useChat } from './useChat'

const pages = { '/': 'Home', '/assistant': 'Assistant', '/evaluation': 'Evaluation' } as const
export type Path = keyof typeof pages
export type Navigate = (to: Path) => void

const readPath = (): Path => {
  const path = window.location.pathname.replace(/(.)\/$/, '$1')
  return path in pages ? (path as Path) : '/'
}

export function Link({ to, go, children, className, current }: { to: Path; go: Navigate; children: ReactNode; className?: string; current?: boolean }) {
  function click(event: MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    go(to)
  }
  return (
    <a href={to} onClick={click} className={className} aria-current={current ? 'page' : undefined}>
      {children}
    </a>
  )
}

export function App() {
  const [path, setPath] = useState(readPath)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const chat = useChat()

  useEffect(() => {
    const onPop = () => setPath(readPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    document.title = `${pages[path]} | TravelMate AI`
    window.scrollTo(0, 0)
  }, [path])

  const go: Navigate = (to) => {
    if (to !== path) window.history.pushState(null, '', to)
    setPath(to)
  }
  function toggleTheme() {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try { localStorage.setItem('theme', next ? 'dark' : 'light') } catch { /* storage blocked */ }
    setDark(next)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn sr-only focus:not-sr-only">Skip to content</a>
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
        <div className="wrap flex flex-wrap items-center gap-x-6 py-3">
          <Link to="/" go={go} className="mr-auto font-display text-xl font-extrabold">TravelMate AI</Link>
          <button type="button" className="chip sm:order-last" onClick={toggleTheme}>{dark ? 'Light mode' : 'Dark mode'}</button>
          <nav aria-label="Main" className="flex w-full gap-6 pt-2 sm:w-auto sm:pt-0">
            {(Object.keys(pages) as Path[]).map((to) => (
              <Link key={to} to={to} go={go} current={to === path} className="py-1 text-muted aria-[current=page]:font-bold aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-signal aria-[current=page]:decoration-4 aria-[current=page]:underline-offset-8">
                {pages[to]}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
        {path === '/assistant' ? <Assistant chat={chat} /> : path === '/evaluation' ? <Evaluation /> : <Landing chat={chat} go={go} />}
      </main>
    </div>
  )
}
