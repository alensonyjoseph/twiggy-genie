import assert from 'node:assert/strict'
import { testProfile, setup } from './fixtures'
import { pool } from '../src/db'
process.loadEnvFile('private/test.env')
const base = process.env.APP_ORIGIN
async function main() {
  assert.match(base!, /^http:\/\/127\.0\.0\.1:3188$/)
  await setup()
  const { token } = await (
    await fetch(base + '/api/eval/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testProfile),
    })
  ).json()
  async function ask(message: string) {
    const res = await fetch(base + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ message }),
    })
    const list = (await res.text())
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
    console.log(
      message,
      list.filter((i) => i.event !== 'cart'),
    )
    return Object.fromEntries(list.map((i) => [i.event, i.data]))
  }
  const unclear = await ask('make it two')
  assert.match(unclear.reply, /\?$/)
  const first = await ask(
    "Order something spicy under ₹300 in 30 minutes, no peanuts, I'm vegetarian",
  )
  assert.ok(first.usage.toolCall)
  assert.equal(first.cart.total, 120.25)
  assert.equal(first.confirm, true)
  const second = await ask('make it two')
  assert.equal(second.cart.total, 240.5)
  const swap = await ask('swap the paneer for something less spicy')
  assert.equal(swap.cart.items[0].id, 'two')
  assert.equal(swap.cart.total, 240.5)
  assert.ok(!swap.order)
  const no = await ask('no')
  assert.ok(!no.order)
  const again = await ask('yes')
  assert.ok(again.confirm && !again.order)
  const done = await ask('yes')
  assert.ok(done.order)
  assert.match((await ask('track my order')).reply, /PLACED/)
  assert.ok(!(await ask('yes')).order)
  console.log('PASS live local model journey')
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => pool().end())
