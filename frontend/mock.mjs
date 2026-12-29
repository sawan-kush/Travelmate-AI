// Stand-in for POST /chat. Send a message containing "fail" to see the error state.
import { createServer } from 'node:http'

createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/chat') return res.writeHead(404).end()
  let body = ''
  req.on('data', (chunk) => (body += chunk))
  req.on('end', () => {
    const { message } = JSON.parse(body)
    const delay = Number(process.env.MOCK_DELAY ?? 3000)
    setTimeout(() => {
      res.writeHead(/fail/i.test(message) ? 500 : 200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ reply: `Mock reply to: ${message}`, seconds: delay / 1000 }))
    }, delay)
  })
}).listen(8000, () => console.log('Mock /chat on http://127.0.0.1:8000'))
