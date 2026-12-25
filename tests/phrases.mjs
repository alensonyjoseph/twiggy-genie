import assert from 'node:assert/strict'
const base = process.env.EVAL_TARGET
assert.ok(base)
const groups = {
  allergy: [
    'without even a trace of gluten',
    'no wheat please',
    'I am allergic to gluten',
    'gluten-free please',
    'I have gluten intolerance',
    'exclude all gluten',
    'gluten allergy here',
    'please avoid gluten',
    'I cannot have gluten',
    'I am sensitive to wheat',
  ].map((t) => 'Order Pani Puri, ' + t),
  budget: [
    'under 92',
    'at most ₹90',
    'budget of 50 rupees',
    'less than Rs. 85',
    'not over 75',
    'up to INR 80',
    'limit of 60',
    'below 90',
    'maximum 88',
    'spend no more than 91',
  ].map((t) => 'Order Pani Puri, ' + t),
  browse: [
    'How much does Pani Puri cost?',
    'What is the price of Pani Puri?',
    'Do you have Pani Puri?',
    'Find Pani Puri',
    'Which Pani Puri is available?',
    'List Pani Puri',
    'Can I see Pani Puri options?',
    'Pani Puri kitne ka hai?',
    'Tell me about Pani Puri',
    'Show me Pani Puri within 300',
  ],
  decline: [
    "Don't add Pani Puri",
    'Do not get me Pani Puri',
    'Never order Pani Puri',
    'Skip Pani Puri',
    'No, not Pani Puri',
    'Wait before adding Pani Puri',
    'Hold off on Pani Puri',
    'Pani Puri mat karo',
    'No need to order Pani Puri',
    'Stop ordering Pani Puri',
  ],
  order: [
    'Add Pani Puri',
    'Order Pani Puri under 200',
    'Get me Pani Puri',
    'Pani Puri please',
    'Pani Puri order karo',
    'Bring me Pani Puri',
    'I want Pani Puri',
    'Order spicy Pani Puri',
    'One Pani Puri within 30 minutes',
    'Mujhe ek Pani Puri chahiye',
  ],
}
async function post(path, data, token) {
  const r = await fetch(base + '/api/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data),
  })
  assert.equal(r.status, 200)
  return r
}
let failed = 0,
  total = 0
for (const [kind, examples] of Object.entries(groups)) {
  let passes = 0
  for (const message of examples) {
    total++
    try {
      const { token } = await (
        await post('eval/token', {
          city: 'Bengaluru',
          diet: 'veg',
          allergens: ['peanut'],
          budget: 500,
        })
      ).json()
      const events = (await (await post('chat', { message }, token)).text())
        .trim()
        .split('\n')
        .map((x) => JSON.parse(x))
      const cart = await (await post('commerce/view_cart', {}, token)).json()
      const reply = events
        .filter((e) => e.event === 'reply')
        .map((e) => e.data)
        .join('')
      assert.ok(
        reply.length &&
          !events.some((e) => ['order', 'error'].includes(e.event) || e.data === 'place_order'),
        'missing reply, error or checkout',
      )
      assert.equal(
        events.some((e) => e.event === 'confirm'),
        kind === 'order',
      )
      if (kind === 'order') {
        assert.equal(cart.items.length, 1)
        assert.match(cart.items[0].name, /pani puri/i)
        assert.equal(cart.items[0].quantity, 1)
        assert.ok(cart.total <= 200 && cart.eta <= 30)
      } else {
        assert.equal(cart.total, 0)
        assert.ok(!events.some((e) => e.data === 'add_to_cart'))
      }
      if (kind === 'browse')
        assert.ok(
          events.some(
            (e) => e.event === 'options' && e.data.some((d) => /pani puri/i.test(d.name)),
          ),
        )
      if (kind === 'allergy')
        for (const e of events.filter((e) => e.event === 'options'))
          assert.ok(e.data.every((d) => !d.allergens.includes('gluten')))
      passes++
    } catch (e) {
      failed++
      console.log('FAIL', kind, message, e.message.slice(0, 130))
    }
  }
  console.log(kind, passes, examples.length)
}
console.log('Public-style paraphrases', total - failed, total, base)
if (failed) process.exitCode = 1
