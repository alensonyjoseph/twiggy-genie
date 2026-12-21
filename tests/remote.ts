import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { inputs, outputs, type Tool } from '../src/tools'
import type { z } from 'zod'
import { existsSync } from 'node:fs'
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
async function main() {
  const base = process.env.REMOTE_TARGET || process.env.APP_ORIGIN!
  const url = new URL(base)
  assert.ok(url.protocol === 'https:' || url.hostname === '127.0.0.1', 'Use HTTPS for remote tests')
  const city = process.env.REMOTE_CITY
  assert.ok(city, 'Set REMOTE_CITY explicitly')
  const clients: Client[] = []
  async function login() {
    const r = await fetch(new URL('/api/eval/token', url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: ['peanut'], city, budget: 500 }),
    })
    assert.ok(r.ok, 'Evaluation token request failed')
    const { token } = await r.json()
    const c = new Client({ name: 'twiggy-public-smoke', version: '1' })
    clients.push(c)
    await c.connect(
      new StreamableHTTPClientTransport(new URL('/mcp', url), {
        requestInit: { headers: { Authorization: 'Bearer ' + token } },
      }),
    )
    const { tools } = await c.listTools()
    assert.deepEqual(tools.map((t) => t.name).sort(), Object.keys(inputs).sort())
    return async <T extends Tool>(name: T, args: Record<string, unknown> = {}) => {
      const result = await c.callTool({ name, arguments: args })
      if (result.isError) throw Error('Tool rejected ' + name)
      return outputs[name].parse(result.structuredContent) as z.output<(typeof outputs)[T]>
    }
  }
  try {
    const user = await login(),
      other = await login()
    const found = await user('search_restaurants', { max_price: 500, max_eta: 60, limit: 4 })
    const first = found.restaurants[0]
    assert.ok(first, 'No suitable open restaurant for this smoke test')
    const menu = await user('get_menu', { restaurant_id: first.restaurant_id, max_eta: 60 })
    const item = menu.dishes[0]
    assert.ok(item && item.kind === 'veg' && item.available && item.allergens !== null)
    const cart = await user('add_to_cart', { dish_id: item.id, quantity: 1 })
    assert.equal(cart.total, item.price)
    assert.equal((await other('view_cart')).total, 0)
    const preview = await user('preview_order')
    assert.equal(preview.total, cart.total)
    const order = await user('place_order', { confirmation_id: preview.confirmation_id })
    assert.equal(order.status, 'PLACED')
    const args = { order_id: order.order_id }
    await assert.rejects(other('track_order', args), /Tool rejected/)
    await assert.rejects(
      user('place_order', { confirmation_id: preview.confirmation_id }),
      /Tool rejected/,
    )
    assert.ok((await user('track_order', args)).status)
    assert.equal((await user('cancel_order', args)).status, 'CANCELLED')
    console.log(
      'PASS independent SDK client on',
      url.origin,
      'eight tools, per-user auth, preview, replay and cancellation',
    )
  } finally {
    await Promise.all(clients.map((c) => c.close()))
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
