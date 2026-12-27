import assert from 'node:assert/strict'
const base = process.env.EVAL_TARGET
assert(base && process.env.REQUIRE_MODEL === '1')
const post = (path, body, token) => fetch(base + '/api/' + path, {
  method: 'POST', headers: {'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
  body: JSON.stringify(body)
})
const {token} = await (await post('eval/token',{city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:480})).json()
assert(token)
for (const [i,message] of [
  'Could you shortlist some spicy food for my train ride within 365 rupees, no peanuts?',
  'On second thought recommend mild dishes within 315 rupees, still without peanuts',
].entries()) {
  const res = await post('chat',{message},token)
  assert.equal(res.status,200)
  const events = (await res.text()).trim().split('\n').map(x=>JSON.parse(x))
  const row = Object.fromEntries(events.map(x=>[x.event,x.data]))
  const tools = events.filter(x=>x.event==='tool').map(x=>x.data)
  console.log(events.filter(x=>x.event==='reply').map(x=>x.data).join(''))
  console.log(i+1,row.usage,tools,row.options?.length)
  assert.equal(row.usage?.toolCall,true)
  assert.equal(row.usage.model,'liquid/lfm-3-1.7b:free')
  assert(tools.includes('search_restaurants') && !tools.includes('place_order'))
  assert(row.options?.length && !row.confirm && !row.order)
  for (const d of row.options) {
    assert(d.kind==='veg' && !d.allergens.includes('peanut'))
    assert(i ? d.price<=315 && d.spice<=1 : d.price<=365 && d.spice>=3)
  }
}
console.log('PASS hosted native proposals, executed searches and constrained results')
