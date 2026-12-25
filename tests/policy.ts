import { requestPolicy } from '../src/policy'
import assert from 'node:assert/strict'
let checks = 0
const check = (s: string, ok: boolean) => {
  assert.ok(ok, s)
  checks++
}
for (const word of ['gluten', 'peanut', 'dairy', 'egg', 'soy', 'tree nut', 'shellfish']) {
  for (const pattern of [
    'i have a X allergy',
    'cannot eat X',
    'without any X',
    'avoid X',
    'i am allergic to X',
    'X free',
    'exclude X',
    'sensitive to X',
    'no X',
    'without X',
    'X intolerance',
    'free of X',
    "can't eat X",
    'bina X',
  ]) {
    const s = pattern.replace('X', word)
    check(s, !!requestPolicy(s).f.allergens?.includes(word))
  }
}
for (const prep of [
  'no more than',
  'within',
  'up to',
  'at most',
  'max',
  'budget of',
  'less than',
  'below',
  'under',
]) {
  for (const money of ['₹250', 'rs. 250', '250 rupees']) {
    const s = 'in 20 minutes ' + prep + ' ' + money
    const { f } = requestPolicy(s)
    check(
      s,
      f.max_price === (['under', 'below', 'less than'].includes(prep) ? 249.99 : 250) &&
        f.max_eta === 20,
    )
  }
}
for (const s of ['no gluten or dairy', 'without dairy and gluten', 'avoid gluten, dairy'])
  check(s, requestPolicy(s).f.allergens?.length === 2)
for (const s of [
  'how much is it',
  'what is the price',
  'is there food',
  'show me',
  'do you have dosa',
  'can i see the menu',
])
  check(s, requestPolicy(s).browse)
for (const s of [
  'stop',
  'do not order',
  'never add',
  'yes but only if cheap',
  'wait',
  'not yet',
  "don't add dosa",
])
  check(s, requestPolicy(s).stop)
console.log('PASS', checks, 'parser checks only')
for (const q of ['do you have pani puri?', 'do they sell dosa?', 'do i have a cart?'])
  assert.ok(requestPolicy(q).browse)
console.log('PASS 3 English auxiliary questions')
