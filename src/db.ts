import { Pool, type PoolClient } from 'pg'
import { createHash, randomBytes } from 'node:crypto'
export type Conn = PoolClient
const globalPool = globalThis as typeof globalThis & { twiggyPool?: Pool }
export function pool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing')
  return (globalPool.twiggyPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    ...(process.env.DB_CA ? {ssl:{ca:process.env.DB_CA, rejectUnauthorized:true}}:{}),
    max: process.env.VERCEL ? 3 : 8,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 10000,
  }))
}
export async function tx<T>(work: (db: Conn) => Promise<T>) {
  const db = await pool().connect()
  try {
    await db.query('BEGIN')
    const result = await work(db)
    await db.query('COMMIT')
    return result
  } catch (e) {
    await db.query('ROLLBACK')
    throw e
  } finally {
    db.release()
  }
}
export const secret = () => randomBytes(32).toString('hex')
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function requireThat(ok: unknown, reason: string, status = 400): asserts ok {
  if (!ok) throw new Problem(reason, status)
}
export async function identify(token: string) {
  const row = (
    await pool().query('SELECT owner FROM sessions WHERE digest=$1 AND expires>now()', [
      digest(token),
    ])
  ).rows[0]
  requireThat(row, 'Sign in again', 401)
  return row.owner as string
}