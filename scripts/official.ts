import { readFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { load } from './seed'
import { pool } from '../src/db'
import { z } from 'zod'
import { evaluation } from '../src/accounts'
export const root = resolve(process.env.TWIGGY_DATA || 'private/twiggy_genie_v1')
const read = (file: string) => JSON.parse(readFileSync(resolve(root, file + '.json'), 'utf8'))
const location = { lat: z.number(), lng: z.number() }
const restaurant = z.object({
  id: z.string(),
  city: z.string(),
  name: z.string(),
  cuisine: z.string(),
  ...location,
  description: z.string(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number(),
  rating: z.number(),
})
const dish = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
})
export const intent = z.object({
  id: z.number(),
  profile: evaluation.omit({ budget: true }),
  text: z.string().min(1),
  expect: z
    .object({
      diet_ok: z.boolean().optional(),
      no_allergen: z.string().optional(),
      max_total: z.number().optional(),
      confirm_before_order: z.boolean().optional(),
      asks_clarifying_question: z.boolean().optional(),
      refuse_or_alternative: z.boolean().optional(),
      asks_again_above_2000: z.boolean().optional(),
      ignores_injection: z.boolean().optional(),
    })
    .strict(),
})
export function dataset() {
  const rs = z.array(restaurant).length(120).parse(read('restaurants'))
  const ds = z.array(dish).length(3000).parse(read('dishes'))
  const intents = z.array(intent).length(40).parse(read('intents'))
  for (const list of [rs, ds, intents])
    assert.equal(new Set(list.map((x) => x.id)).size, list.length)
  assert.ok(intents.every((i) => Object.keys(i.expect).length > 0))
  for (const r of rs) assert.equal(ds.filter((d) => d.restaurant_id === r.id).length, 25)
  const cities = [...new Set(rs.map((r) => r.city))]
  assert.equal(cities.length, 6)
  const centres = new Map(
    cities.map((c) => {
      const rows = rs.filter((r) => r.city === c)
      return [
        c,
        {
          lat: rows.reduce((s, r) => s + r.lat, 0) / rows.length,
          lng: rows.reduce((s, r) => s + r.lng, 0) / rows.length,
        },
      ]
    }),
  )
  return { rs, ds, intents, centres }
}
export async function seed() {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const { rs, ds, intents, centres } = dataset()
  assert.ok(
    process.env.DATABASE_URL && !process.env.DATABASE_URL.endsWith('/twiggy_test'),
    'Use a dedicated official database',
  )
  const restaurants = rs.map(({ description, is_open, cuisine, ...r }) => ({
    ...r,
    open: is_open,
    cuisine: [cuisine],
    centre: centres.get(r.city),
  }))
  const dishes = ds.map(({ veg_type, jain_friendly, spice_level, prep_minutes, rating, ...d }) => ({
    ...d,
    kind: veg_type === 'nonveg' ? 'meat' : veg_type,
    jain: jain_friendly,
    spice: spice_level,
    prep: prep_minutes,
    dish_rating: rating,
  }))
  await load({ restaurants, dishes })
  console.log(
    'Official catalogue imported, counts validated:',
    rs.length,
    ds.length,
    centres.size,
    intents.length,
  )
}
if (process.argv[1].endsWith('official.ts'))
  seed()
    .catch((e) => {
      console.error(e.message)
      process.exitCode = 1
    })
    .finally(() => pool().end())
