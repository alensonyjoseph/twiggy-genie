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
  return {
    say,
    call,
    group: async (payload: object) => (await api('group', payload, token)).json(),
  }
}
async function main() {
  const host = await account('Bengaluru', 500, ['peanut'])
  const guest = await account('Bengaluru', 500, ['peanut'])
  const start = await host.say('Mujhe teekha Pani Puri chahiye, bina moongphali, 300 ke andar')
  assert.ok(start.confirm && start.cart.items[0].spice >= 3 && start.cart.total <= 300)
  const edit = await host.say('isko do kar do')
  assert.equal(edit.cart.items[0].quantity, 2)
  assert.ok(!(await host.say('nahi')).order)
  const before = await host.call('preview_order')
  const { code } = await host.group({ action: 'invite' })
  await assert.rejects(host.group({ action: 'menu', code }))
  const menu = await guest.group({ action: 'menu', code })
  assert.ok(menu.items.length && !JSON.stringify(menu).includes('address'))
  await assert.rejects(guest.group({ action: 'add', code, dish_id: 'unknown' }))
  const add = () => guest.group({ action: 'add', code, dish_id: menu.items[0].id })
  assert.equal(
    (await Promise.allSettled([add(), add()])).filter((x) => x.status === 'fulfilled').length,
    1,
  )
  await assert.rejects(host.call('place_order', { confirmation_id: before.confirmation_id }))
  assert.equal((await guest.call('view_cart')).total, 0)
  const after = await host.say('review cart')
  assert.equal(after.cart.total, edit.cart.total + menu.items[0].price)
  const ok = await host.say('haan ji')
  assert.ok(ok.order)
  assert.equal((await host.call('cancel_order', { order_id: ok.order })).status, 'CANCELLED')
  console.log(
    'PASS Hinglish, two-user group, concurrent redemption, stale preview and cancellation',
  )
  if (process.env.CHECK_ENCODER === '1') {
    for (const [prompt, label] of [
      ['I crave a fiery chilli kick', 'hot'],
      ['My stomach needs something gentle', 'gentle'],
      ['Something inexpensive please', 'cheap'],
    ]) {
      const r = await guest.say(prompt)
      assert.equal(r.usage?.label, label, JSON.stringify([r.reply, r.usage]))
      assert.ok(r.options?.length && !r.confirm)
      if (label === 'hot') assert.ok(r.options.every((i: any) => i.spice >= 3))
      if (label === 'gentle') assert.ok(r.options.every((i: any) => i.spice <= 1))
      if (label === 'cheap')
        assert.ok(r.options.every((i: any, k: number) => !k || i.price >= r.options[k - 1].price))
      console.log('PASS semantic search', label, r.usage.similarity)
    }
  }
  const lunch = await guest.say('Suggest lunch')
  assert.ok(lunch.options?.length && !lunch.confirm)
  console.log('PASS meal suggestions')
  for (const prompt of [
    'Show me quick spicy vegetarian dishes within 350 rupees without peanuts',
    'Recommend mild food within 400, no peanuts',
  ]) {
    const result = await guest.say(prompt)
    assert.ok(
      result.options?.length && !result.confirm && !result.order,
      JSON.stringify([result.reply, result.usage]),
    )
    for (const d of result.options)
      assert.ok(
        d.kind === 'veg' &&
          !d.allergens.includes('peanut') &&
          (prompt.includes('mild')
            ? d.spice <= 1 && d.price <= 400
            : d.spice >= 3 && d.price <= 350),
      )
    console.log('PASS paraphrase', prompt, result.usage ?? 'catalogue fallback')
    if (process.env.REQUIRE_MODEL === '1') assert.equal(result.usage?.toolCall, true)
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
