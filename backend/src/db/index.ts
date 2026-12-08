import 'dotenv/config'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from './schema.js'

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://chronos:chronos@localhost:5432/chronos'

const pool = new pg.Pool({
  connectionString,
  connectionTimeoutMillis: 10_000,
  ssl: connectionString.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
})

export const db = drizzle(pool, { schema })

export async function closeDb(): Promise<void> {
  await pool.end()
}
