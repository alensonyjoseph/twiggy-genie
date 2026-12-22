import { z } from 'zod'
import { restaurant, dish } from '../src/catalogue'
import { tx, requireThat } from '../src/db'

export async function load(input: unknown, testing = false) {
  const data = z.object({ restaurants: z.array(restaurant), dishes: z.array(dish) }).parse(input)
  if (testing) {
    const url = new URL(process.env.DATABASE_URL!)
    requireThat(
      url.hostname === '127.0.0.1' && url.pathname === '/twiggy_test',
      'Fixture database required',
    )
  } else
    requireThat(
      data.restaurants.length === 120 &&
        data.dishes.length === 3000 &&
        new Set(data.restaurants.map((r) => r.city)).size === 6,
      'Official counts do not match',
    )
  for (const rows of [data.restaurants, data.dishes])
    requireThat(new Set(rows.map((r) => r.id)).size === rows.length, 'Duplicate catalogue ID')
  await tx(async (db) => {
    if (!testing)
      requireThat(
        !(await db.query('SELECT 1 FROM restaurants LIMIT 1')).rowCount,
        'Seed into an empty database',
      )
    if (!testing) {
      await db.query("INSERT INTO restaurants SELECT row->>'id',row->>'city',row FROM jsonb_array_elements($1) AS row",[JSON.stringify(data.restaurants)])
      await db.query("INSERT INTO dishes SELECT row->>'id',row->>'restaurant_id',row FROM jsonb_array_elements($1) AS row",[JSON.stringify(data.dishes)])
      return
    }
    for (const r of data.restaurants)
      await db.query(
        'INSERT INTO restaurants VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET data=excluded.data,city=excluded.city',
        [r.id, r.city, r],
      )
    for (const d of data.dishes)
      await db.query(
        'INSERT INTO dishes VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET data=excluded.data,restaurant=excluded.restaurant',
        [d.id, d.restaurant_id, d],
      )
  })
}