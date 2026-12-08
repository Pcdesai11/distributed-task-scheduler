import 'dotenv/config'
import { Queue, Worker, type JobsOptions } from 'bullmq'

export const QUEUE_NAME = 'chronos-jobs'
export const JOB_NAME = 'run-job'

export interface QueueJobData {
  jobId: string
  handler: string
  payload: Record<string, unknown>
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function parseRedisUrl(url: string) {
  const parsed = new URL(url)
  const useTls = parsed.protocol === 'rediss:'
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    username: parsed.username ? safeDecode(parsed.username) : undefined,
    password: parsed.password ? safeDecode(parsed.password) : undefined,
    maxRetriesPerRequest: null as null,
    connectTimeout: 10_000,
    ...(useTls ? { tls: {} } : {}),
  }
}

function redisConfig() {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379'
  try {
    return parseRedisUrl(url)
  } catch (err) {
    console.error('Invalid REDIS_URL. Use the Upstash rediss:// URL.', err)
    return parseRedisUrl('redis://127.0.0.1:6379')
  }
}

export const redisConnection = redisConfig()

export const jobQueue = new Queue<QueueJobData>(QUEUE_NAME, {
  connection: redisConnection,
})

jobQueue.on('error', (err) => {
  console.error('Redis queue error:', err.message)
})

const PRIORITY_MAP = {
  critical: 1,
  high: 2,
  normal: 3,
  low: 4,
} as const

export function getQueueJobOptions(
  priority: keyof typeof PRIORITY_MAP,
  maxRetries: number,
): JobsOptions {
  return {
    priority: PRIORITY_MAP[priority],
    attempts: maxRetries + 1,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  }
}

export async function enqueueJob(
  data: QueueJobData,
  priority: keyof typeof PRIORITY_MAP,
  maxRetries: number,
): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Timed out connecting to Redis. Check REDIS_URL.')),
      12_000,
    )
  })
  try {
    await Promise.race([
      jobQueue.add(JOB_NAME, data, getQueueJobOptions(priority, maxRetries)),
      timeout,
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export { Worker, redisConnection as createQueueConnection }
