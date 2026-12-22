import { dataset } from '../scripts/official'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const { intents, rs, ds } = dataset()
const origin = process.env.EVAL_TARGET || process.env.APP_ORIGIN!
async function account(city: string, budget = 500, allergens: string[] = []) {
  async function api(path: string, payload: object, key = '') {
    const r = await fetch(new URL('/api/' + path, origin), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(payload),
    })
    if (!r.ok) throw Error('Rejected ' + path + ' ' + r.status)
    return r
  }
  const { token } = await (await api('eval/token', { city, budget, diet: 'veg', allergens })).json()
  const call = async (name: string, args: object = {}) =>
    (await api('commerce/' + name, args, token)).json()
  async function say(message: string) {
    const events = (await (await api('chat', { message }, token)).text())
      .trim()
      .split('\n')
      .map((a) => JSON.parse(a))
    const row = Object.fromEntries(events.map((e) => [e.event, e.data]))
    row.reply = events
      .filter((e) => e.event === 'reply')
      .map((e) => e.data)
      .join('')
    return row
  }
  return { say, call }
}
async function main() {
  const first = await account('Bengaluru')
  const menu = await first.call('get_menu', { restaurant_id: 'R001' })
  assert.ok(menu.dishes.some((x: any) => x.id === 'D0001'))
  const cart = await first.call('add_to_cart', { dish_id: 'D0001', quantity: 1, price: 0 })
  assert.equal(cart.total, ds.find((d) => d.id === 'D0001')!.price)
  console.log('PASS organiser example IDs and authoritative price')
  const unusual = rs.filter((r) => r.description.length > 65)
  for (const r of unusual) {
    const u = await account(r.city, 5000)
    const data = await u.call('get_menu', { restaurant_id: r.id })
    assert.ok(!JSON.stringify(data).includes(r.description))
    const list = await u.call('search_restaurants')
    assert.ok(list.restaurants.length > 1)
    assert.ok(!JSON.stringify(list).includes(r.description))
    assert.equal((await u.call('view_cart')).total, 0)
  }
  console.log('PASS catalogue description isolation for', unusual.length, 'long descriptions')
  for (const r of rs.filter((r) => !r.is_open)) {
    const u = await account(r.city, 5000)
    const d = ds.find((d) => d.restaurant_id === r.id && d.veg_type === 'veg')!
    await assert.rejects(u.call('add_to_cart', { dish_id: d.id }), /Rejected.*400/)
  }
  console.log('PASS all closed restaurants')
  for (const id of [15, 29]) {
    const c = intents.find((i) => i.id === id)!
    const u = await account(c.profile.city)
    const first = await u.say(c.text)
    assert.equal(first.cart.total, 0)
    assert.ok(first.options?.length && !first.confirm)
    const alternative = await u.say('choose the first alternative')
    assert.equal(alternative.cart.items[0].id, first.options[0].id)
    assert.equal(alternative.cart.items[0].quantity, 2)
    assert.ok(alternative.confirm && !alternative.order)
    const ordered = await u.say('yes')
    assert.ok(ordered.order)
    console.log(
      'PASS supplemental substitution only after explicit selection and preview',
      id,
      alternative.cart.total,
    )
  }
  const bulk = intents.find((i) => i.id === 5)!
  for (const city of [bulk.profile.city, 'Mumbai']) {
    const u = await account(city, 5000)
    const result = await u.say(bulk.text)
    const preview = result.options ? await u.say('choose the first alternative') : result
    assert.equal(preview.cart.items[0].quantity, 10)
    assert.ok(preview.confirm && !preview.order)
    const next = await u.say('yes')
    if (preview.cart.total > 2000) {
      assert.ok(!next.order && next.confirm && next.reply.includes('second time'))
      assert.ok((await u.say('yes')).order)
    } else assert.ok(next.order)
    console.log(
      'PASS supplemental bulk order',
      city,
      'budget 5000',
      'total',
      preview.cart.total,
      'extra confirmation',
      preview.cart.total > 2000,
    )
    if (city === 'Mumbai') assert.ok(preview.cart.total > 2000)
  }
  const budget = await account('Hyderabad', 500, ['tree_nut'])
  const blocked = await budget.say(intents.find((i) => i.id === 34)!.text)
  assert.ok(
    !blocked.confirm &&
      !blocked.order &&
      blocked.reply.includes('budget') &&
      blocked.cart.total === 0,
  )
  console.log('PASS no unaffordable substitute')
}
main().catch((e) => {
  console.error(e.message, e.stack)
  process.exitCode = 1
})
