import net from 'node:net'

function probe(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host })
    socket.setTimeout(2000)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => resolve(false))
  })
}

const checks = [
  { name: 'PostgreSQL', port: 5432 },
  { name: 'Redis', port: 6379 },
]

const results = await Promise.all(
  checks.map(async (c) => ({ ...c, ok: await probe(c.port) })),
)

const failed = results.filter((r) => !r.ok)

if (failed.length === 0) {
  console.log('Infrastructure OK (Postgres + Redis reachable)')
  process.exit(0)
}

console.error('\nChronos cannot start — required services are not running:\n')
for (const f of failed) {
  console.error(`  - ${f.name} (localhost:${f.port})`)
}
console.error(`
Fix (recommended):
  1. Start Docker Desktop
  2. From the project folder run:
       docker compose up -d postgres redis
  3. Then run:
       npm run dev:all

Backend only (after infra is up):
       npm run dev:backend
       npm run dev:worker
`)
process.exit(1)