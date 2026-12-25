// Verify that a chat allergy also revokes prior capabilities used outside Genie.
import assert from 'node:assert/strict'
const base = process.env.EVAL_TARGET
assert.ok(base)
async function post(path, data, token) {
  return fetch(base + '/api/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data),
  })
}
const { token } = await (
  await post('eval/token', { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 })
).json()
const act = (name, data = {}) => post('commerce/' + name, data, token)
const ask = async (message) =>
  (await (await post('chat', { message }, token)).text())
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
await ask('Order Pani Puri')
const quote = await (await act('preview_order')).json()
assert.ok(quote.confirmation_id && quote.items[0].allergens.includes('gluten'))
const result = await ask('I cannot eat gluten')
assert.ok(!result.some((e) => e.event === 'order' || e.event === 'confirm'))
assert.equal((await act('place_order', { confirmation_id: quote.confirmation_id })).ok, false)
assert.equal((await act('preview_order')).ok, false)
assert.equal((await act('add_to_cart', { dish_id: quote.items[0].id })).ok, false)
assert.ok((await act('add_to_cart', { dish_id: quote.items[0].id, operation: 'remove' })).ok)
assert.equal((await (await act('view_cart')).json()).total, 0)
console.log(
  'PASS new chat allergy blocks old approval, fresh quote and direct additions while permitting removal',
)
