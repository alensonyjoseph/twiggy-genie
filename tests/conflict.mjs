import assert from 'node:assert/strict'
const base = process.env.EVAL_TARGET
let token
async function post(path, data = {}) {
  return fetch(base + '/api/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data),
  })
}
async function chat(message) {
  const events = (await (await post('chat', { message })).text())
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  console.log(
    message,
    events
      .filter((e) => e.event === 'reply' || e.event === 'error')
      .map((e) => e.data)
      .join(''),
  )
  assert.ok(!events.some((e) => ['error', 'order'].includes(e.event)))
  return Object.fromEntries(events.map((e) => [e.event, e.data]))
}
for (const budget of [150, 500]) {
  token = null
  token = (
    await (
      await post('eval/token', {
        city: 'Bengaluru',
        diet: 'veg',
        allergens: ['peanut'],
        budget: 600,
      })
    ).json()
  ).token
  const first = await chat('Order Pani Puri')
  assert.ok(first.confirm)
  const before = await (await post('commerce/preview_order')).json()
  const update = await chat(
    'Make it two, keep it under ₹' + budget + ', and actually I am allergic to gluten.',
  )
  assert.ok(!update.confirm)
  const current = await (await post('commerce/view_cart')).json()
  assert.equal(current.total, before.total)
  assert.ok(current.checks.conflicts.length && current.checks.avoid.includes('gluten'))
  assert.equal(current.checks.budget, budget - 0.01)
  assert.ok(!(await post('commerce/place_order', { confirmation_id: before.confirmation_id })).ok)
  if (update.options?.length) {
    const replacement = await chat('Choose the first alternative')
    assert.ok(
      replacement.confirm &&
        replacement.cart.total < budget &&
        replacement.cart.items[0].quantity === 2,
    )
    assert.equal(replacement.cart.checks.conflicts.length, 0)
    assert.ok(!replacement.cart.items[0].allergens.includes('gluten'))
    await chat('No')
  } else assert.equal(budget, 150)
  console.log('PASS mixed constraints', budget)
}
