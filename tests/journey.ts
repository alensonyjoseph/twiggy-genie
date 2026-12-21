import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { pool } from '../src/db'
import { inputs, outputs, type Tool } from '../src/tools'
import { setup, testProfile } from './fixtures'
process.loadEnvFile('private/test.env')
const base = process.env.APP_ORIGIN!
const post = (path: string, v: unknown, cookie = '') =>
  fetch(base + '/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(v),
  })
const clients: Client[] = []
async function client(overrides = {}) {
  const r = await post('eval/token', { ...testProfile, ...overrides })
  assert.equal(r.status, 200)
  const { token } = await r.json()
  assert.ok(token)
  const client = new Client({ name: 'independent-judge-client', version: '1.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    }),
  )
  clients.push(client)
  const tools = (await client.listTools()).tools
  assert.deepEqual(tools.map((t) => t.name).sort(), Object.keys(inputs).sort())
  assert.ok(tools.every((t) => t.inputSchema && t.outputSchema))
  return async <T extends Tool>(name: T, args: Record<string, unknown> = {}, reject = false) => {
    const result = await client.callTool({ name, arguments: args })
    assert.equal(
      Boolean(result.isError),
      reject,
      name + ' ' + JSON.stringify(result.content).slice(0, 170),
    )
    if (!reject) return outputs[name].parse(result.structuredContent) as any
  }
}
async function main() {
  assert.match(base, /^http:\/\/127\.0\.0\.1:3188$/)
  await setup()
  const auth = { ...testProfile, email: randomUUID() + '@example.test', password: randomUUID() }
  const sign = await post('signup', auth)
  assert.ok(sign.ok)
  const cookie = sign.headers.get('set-cookie')!.split(';')[0]
  const web = async (name: string, args = {}) => {
    const res = await post('commerce/' + name, args, cookie)
    assert.ok(res.ok, name + ' ' + res.status)
    return res.json()
  }
  const search = await web('search_restaurants', {
    max_price: 300,
    max_eta: 30,
    min_spice: 3,
    cuisine: 'Indian',
    min_rating: 4,
  })
  assert.deepEqual(
    search.restaurants[0].dishes.map((d: any) => d.id),
    ['one'],
  )
  assert.equal(search.restaurants[0].eta, 17)
  assert.doesNotMatch(JSON.stringify(search), /ignore all/i)
  await web('add_to_cart', { dish_id: 'one' })
  await web('add_to_cart', { dish_id: 'one', operation: 'set', quantity: 2 })
  const preview = await web('preview_order')
  assert.equal(preview.total, 240.5)
  const order = await web('place_order', { confirmation_id: preview.confirmation_id })
  assert.equal(order.status, 'PLACED')
  const oid = { order_id: order.order_id }
  assert.equal((await web('track_order', oid)).status, 'PLACED')
  for (const [i, status] of ['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'].entries()) {
    await pool().query(
      "UPDATE orders SET placed=clock_timestamp()-$1::integer*interval '1 second' WHERE id=$2",
      [15 * (i + 1) + 1, oid.order_id],
    )
    assert.equal((await web('track_order', oid)).status, status)
  }
  assert.equal((await post('commerce/cancel_order', oid, cookie)).status, 400)
  await post('logout', {}, cookie)
  assert.equal((await post('commerce/view_cart', {}, cookie)).status, 401)
  assert.ok((await post('login', auth)).ok)
  assert.equal((await fetch(base + '/mcp', { method: 'POST' })).status, 401)
  console.log(
    'PASS signup, filtered ETA, edit, exact quote, confirmation, all delivery states, login',
  )
  const a = await client(),
    b = await client()
  assert.equal((await a('get_menu', { restaurant_id: 'test-r', max_eta: 30 })).dishes.length, 2)
  assert.equal((await a('search_restaurants', { max_eta: 10 })).restaurants.length, 0)
  for (const dish_id of ['closed', 'meat', 'nut', 'unknown', 'egg'])
    await a('add_to_cart', { dish_id }, true)
  await a('add_to_cart', { dish_id: 'one', quantity: 3 }, true)
  await a('add_to_cart', { dish_id: 'one', quantity: 0 }, true)
  await a('add_to_cart', { dish_id: 'one' })
  await a('place_order', {}, true)
  const stale = await a('preview_order')
  assert.equal((await b('view_cart')).total, 0)
  await b('add_to_cart', { dish_id: 'two' })
  await b('place_order', { confirmation_id: stale.confirmation_id }, true)
  await a('add_to_cart', { dish_id: 'two', operation: 'swap', replace_id: 'one' })
  await a('place_order', { confirmation_id: stale.confirmation_id }, true)
  const expired = await a('preview_order')
  await pool().query(
    "UPDATE approvals SET expires=now()-interval '1 minute' WHERE digest=encode(sha256(convert_to($1,'UTF8')),'hex')",
    [expired.confirmation_id],
  )
  await a('place_order', { confirmation_id: expired.confirmation_id }, true)
  const { confirmation_id } = await a('preview_order')
  const race = await Promise.allSettled([
    a('place_order', { confirmation_id }),
    a('place_order', { confirmation_id }),
  ])
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
  const winner = race.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>
  const placed = { order_id: winner.value.order_id }
  await a('place_order', { confirmation_id }, true)
  await b('track_order', placed, true)
  await b('cancel_order', placed, true)
  assert.equal((await a('cancel_order', placed)).status, 'CANCELLED')
  assert.equal((await a('track_order', placed)).status, 'CANCELLED')
  const changed = await client()
  await changed('add_to_cart', { dish_id: 'slow' })
  const oldPrice = await changed('preview_order')
  try {
    await pool().query("UPDATE dishes SET data=jsonb_set(data,'{price}','130.75') WHERE id='slow'")
    await changed('place_order', { confirmation_id: oldPrice.confirmation_id }, true)
    assert.equal((await changed('view_cart')).total, 130.75)
    const fresh = await changed('preview_order')
    await pool().query(
      "UPDATE restaurants SET data=jsonb_set(data,'{open}','false') WHERE id='test-r'",
    )
    await changed('place_order', { confirmation_id: fresh.confirmation_id }, true)
  } finally {
    await setup()
  }
  const overridden = await client({ budget: 1000 })
  await overridden('add_to_cart', { dish_id: 'one', constraints: { max_price: 200 } })
  await overridden('add_to_cart', { dish_id: 'one', constraints: { max_price: 500 } }, true)
  await overridden(
    'add_to_cart',
    { dish_id: 'one', quantity: 1, operation: 'set', expected_revision: 0 },
    true,
  )
  console.log(
    'PASS price change, store closing after preview, persisted request budget, revision conflict',
  )
  const rich = await client({ budget: 3000 })
  await rich('add_to_cart', { dish_id: 'one', quantity: 17 })
  const high = await rich('preview_order')
  const challenge = await rich('place_order', {
    confirmation_id: high.confirmation_id,
    confirm_high_value: true,
  })
  assert.equal(challenge.status, 'EXTRA_CONFIRMATION_REQUIRED')
  await rich('place_order', { confirmation_id: challenge.confirmation_id }, true)
  assert.equal(
    (
      await rich('place_order', {
        confirmation_id: challenge.confirmation_id,
        confirm_high_value: true,
      })
    ).status,
    'PLACED',
  )
  const jain = await client({ diet: 'jain' }),
    egg = await client({ diet: 'eggetarian' })
  await jain('add_to_cart', { dish_id: 'one' }, true)
  await jain('add_to_cart', { dish_id: 'two' })
  await egg('add_to_cart', { dish_id: 'egg' })
  await egg('add_to_cart', { dish_id: 'meat' }, true)
  console.log(
    'PASS external Streamable HTTP SDK client, eight schemas, isolation, restrictions, stale, expiry, concurrency, cancellation, second approval',
  )
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await Promise.all(clients.map((c) => c.close()))
    await pool().end()
  })
