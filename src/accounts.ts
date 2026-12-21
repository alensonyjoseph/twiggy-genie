import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import { secret, tx, digest, requireThat, Problem } from './db'
const derive = promisify(scrypt)
export const diet = z.enum(['veg', 'jain', 'eggetarian', 'nonveg'])
export const money = z
  .number()
  .positive()
  .max(1000000)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6)
const word = z.string().trim().min(1).max(100)
export const evaluation = z.object({
  city: word,
  diet,
  allergens: z.array(word).max(50),
  budget: money,
})
export const profile = evaluation
  .extend({
    address: z.string().trim().min(1).max(250),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine((p) => (p.lat === undefined) === (p.lng === undefined))
export type Profile = z.infer<typeof profile>
const credentials = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(10).max(128),
})
export async function session(action: 'eval' | 'signup' | 'login', body: unknown) {
  const creds = action === 'eval' ? undefined : credentials.parse(body)
  const p =
    action === 'eval'
      ? { ...evaluation.parse(body), address: 'Evaluation city centre' }
      : action === 'signup'
        ? profile.parse(body)
        : null
  const salt = randomBytes(16).toString('hex')
  const hash =
    action === 'signup'
      ? salt + ':' + ((await derive(creds!.password, salt, 64)) as Buffer).toString('hex')
      : null
  return tx(async (db) => {
    let owner: string
    if (action === 'login') {
      const row = (
        await db.query('SELECT id,password_hash FROM accounts WHERE email=$1', [creds!.email])
      ).rows[0]
      const [s, key] = row?.password_hash?.split(':') ?? [salt, '00'.repeat(64)]
      const derived = (await derive(creds!.password, s, 64)) as Buffer
      requireThat(
        timingSafeEqual(derived, Buffer.from(key, 'hex')) && row,
        'Invalid credentials',
        401,
      )
      owner = row.id
    } else {
      const row = (
        await db.query(
          'INSERT INTO accounts(email,password_hash,profile) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',
          [creds?.email, hash, p],
        )
      ).rows[0]
      if (!row) throw new Problem('Email already registered', 409)
      owner = row.id
    }
    const token = secret()
    await db.query('INSERT INTO sessions(digest,owner) VALUES($1,$2)', [digest(token), owner])
    return token
  })
}
