import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { dataset, root } from './official'
const checksums = {
  'dishes.json': 'C83E1DEA36BC499CC46E5B01205694A7C3315D16720AB6CAEA08B3ED15B15C23',
  'intents.json': '9135AEE90A94CC974C912253203610D96D07E3C94F9AFA4B1B42BD012DF0A2BC',
  'restaurants.json': '4B5456C2FC5D90E8F641A93BF0ED376503597E3EAB25F3B7B5B1142235EAED08',
}
for (const [file, hash] of Object.entries(checksums)) {
  assert.equal(
    createHash('sha256')
      .update(readFileSync(join(root, file)))
      .digest('hex')
      .toUpperCase(),
    hash,
    file,
  )
}
const { ds, rs, intents } = dataset()
const prices = (city: string) =>
  ds.filter((d) => rs.some((r) => r.id === d.restaurant_id && r.city === city && r.is_open))
for (const sample of intents.filter((x) => x.expect.asks_again_above_2000)) {
  assert.equal(sample.profile.budget, 400)
  assert.ok(sample.profile.budget <= 2000)
  console.log(
    'Conflicting profile ceiling and high-value expectation',
    sample.id,
    sample.profile.budget,
  )
}
for (const city of ['Pune', 'Delhi']) {
  const exact = prices(city).filter((d) => /chicken biryani/i.test(d.name))
  assert.equal(exact.length, 0, city)
}
assert.ok(!prices('Pune').some((d) => /paneer biryani/i.test(d.name)))
const eligible = prices('Hyderabad').filter(
  (d) => d.veg_type === 'veg' && !d.allergens.includes('tree_nut'),
)
assert.equal(Math.min(...eligible.map((d) => d.price)), 184)
console.log(
  'PASS archive hashes and feasibility checks',
  rs.length,
  ds.length,
  intents.length,
  'distinct texts',
  new Set(intents.map((c) => c.text)).size,
)
