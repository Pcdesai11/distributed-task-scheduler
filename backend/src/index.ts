import 'dotenv/config'
import { spawn } from 'node:child_process'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { createApp } from './app.js'
import { db, closeDb } from './db/index.js'
import { seedAll } from './seed.js'
import { runHealthChecks } from './routes/workers.js'
import * as store from './store/postgresStore.js'

const PORT = Number(process.env.PORT ?? 3001)

async function prepareData() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set')
  }
  console.log('Running migrations...')
  await migrate(db, { migrationsFolder: './drizzle' })
  await store.initJobCounter()

  if (process.env.SEED_DEMO_DATA === 'true') {
    console.log('Seeding demo data...')
    await seedAll()
  } else {
    const workers = await store.getAllWorkers()
    if (workers.length === 0) {
      await seedAll({ workersOnly: true })
    }
    const metrics = await store.getMetricsState()
    if (metrics.successRateHistory.length === 0) {
      await seedAll({ metricsOnly: true })
    }
  }
}

function startWorker() {
  if (process.env.RUN_WORKER !== 'true') return
  const child = spawn(process.execPath, ['dist/worker.js'], { stdio: 'inherit' })
  child.on('exit', (code) => {
    console.error(`Worker exited with code ${code}`)
  })
}

async function bootstrap() {
  const app = createApp()
  await new Promise<void>((resolve) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Chronos API running on http://0.0.0.0:${PORT}`)
      resolve()
    })
  })

  startWorker()

  try {
    await prepareData()
    setInterval(() => {
      runHealthChecks().catch(console.error)
    }, 10_000)
  } catch (err) {
    console.error('Database setup failed. Check DATABASE_URL on this service.', err)
  }
}

bootstrap().catch(async (err) => {
  console.error('Failed to start API:', err)
  await closeDb()
  process.exit(1)
})
