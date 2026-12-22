import assert from 'node:assert/strict'
import { dataset } from '../scripts/official'
const { rs, ds } = dataset()
const base = process.env.EVAL_TARGET!
async function post(path: string, data: object, key = '') {
  return fetch(new URL('/api/' + path, base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(data),
  })
}
async function fresh(overrides: object = {}) {
  const { token } = await (
    await post('eval/token', {
      city: 'Bengaluru',
      diet: 'veg',
      budget: 500,
      allergens: [],
      ...overrides,
    })
  ).json()
  assert.ok(token)
  return async (name: string, args: object = {}) => post('commerce/' + name, args, token)
}
async function main() {
  const open = new Set(rs.filter((r) => r.city === 'Bengaluru' && r.is_open).map((r) => r.id))
  const available = ds.filter((d) => open.has(d.restaurant_id) && d.price < 500)
  const dish = available.find((d) => d.veg_type === 'veg' && d.allergens.length)!
  const meat = available.find((d) => d.veg_type === 'nonveg')!
  const restricted = await fresh({ allergens: dish.allergens })
  const u = await fresh(),
    other = await fresh()
  const add = { dish_id: dish.id }
  for (const r of [
    await restricted('add_to_cart', add),
    await u('add_to_cart', { dish_id: meat.id }),
    await u('add_to_cart', { ...add, quantity: 99, price: 1 }),
    await post('commerce/view_cart', {}),
  ])
    assert.ok([400, 401, 409].includes(r.status))
  assert.equal((await (await u('view_cart')).json()).total, 0)
  assert.equal((await (await u('add_to_cart', add)).json()).total, dish.price)
  const { confirmation_id } = await (await u('preview_order')).json()
  assert.ok(confirmation_id)
  const args = { confirmation_id }
  assert.ok((await other('add_to_cart', add)).ok)
  assert.equal((await other('place_order', args)).status, 409)
  const pair = await Promise.all([u('place_order', args), u('place_order', args)])
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 400])
  assert.equal((await pair.find((r) => !r.ok)!.json()).error, 'Cart is empty')
  const { order_id } = await pair.find((r) => r.ok)!.json()
  assert.equal((await other('cancel_order', { order_id })).status, 404)
  assert.equal((await (await u('cancel_order', { order_id })).json()).status, 'CANCELLED')
  console.log(
    'PASS live allergy, diet, budget, auth, competing placements and isolated cancellation',
  )
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
