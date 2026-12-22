import { digest, pool, requireThat } from './db'
export async function countUsage(
  group: string,
  scope: string,
  windowSeconds: number,
  limit: number,
) {
  if (!process.env.VERCEL) return
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds)
  const result = await pool().query(
    'INSERT INTO use_buckets(id,starts,hits) VALUES($1,$2,1) ON CONFLICT(id) DO UPDATE SET starts=excluded.starts,hits=CASE WHEN use_buckets.starts=excluded.starts THEN use_buckets.hits+1 ELSE 1 END RETURNING hits',
    [digest(group + '|' + scope), bucket],
  )
  requireThat(result.rows[0].hits <= limit, 'Request limit reached. Please try later.', 429)
}
