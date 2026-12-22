import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as ort from 'onnxruntime-web'
import { filters } from './catalogue'

// Sentence embeddings select a read-only tool proposal. No model can sign a purchase.
const examples = [
  ['hot', 'a fiery meal with a serious chilli kick'],
  ['hot', 'spicy dishes that bring the heat'],
  ['gentle', 'gentle food with almost no heat'],
  ['gentle', 'mild dishes easy on my stomach'],
  ['fast', 'something that can get here as soon as possible'],
  ['fast', 'I am in a rush and need a quick bite'],
  ['cheap', 'what is the most affordable food on the menu'],
  ['cheap', 'save me money with an inexpensive meal'],
  ['any', 'suggest some food for my next meal'],
  ['any', 'what should I eat today'],
] as const
type Label = (typeof examples)[number][0]
async function load() {
  const dir = join(process.cwd(), 'encoder')
  const vocab = new Map(
    readFileSync(join(dir, 'vocab.txt'), 'utf8')
      .trimEnd()
      .split(/\r?\n/)
      .map((w, i) => [w, i]),
  )
  ort.env.wasm.numThreads = 1
  const session = await ort.InferenceSession.create(
    new Uint8Array(readFileSync(join(dir, 'encoder.onnx'))),
    { executionProviders: ['wasm'] },
  )
  async function embed(sentence: string) {
    const ids = [101]
    for (const raw of sentence
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .match(/[a-z0-9]+|[^\s]/g) ?? []) {
      let word = raw
      if (word.length > 64) {
        ids.push(100)
        continue
      }
      let prefix = ''
      while (word.length) {
        let n = word.length
        while (n && !vocab.has(prefix + word.slice(0, n))) n--
        ids.push(n ? vocab.get(prefix + word.slice(0, n))! : 100)
        if (!n) break
        word = word.slice(n)
        prefix = '##'
      }
      if (ids.length >= 80) break
    }
    ids.push(102)
    const tensor = (v: number[]) =>
      new ort.Tensor('int64', BigInt64Array.from(v.map(BigInt)), [1, v.length])
    const outputs = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(ids.map(() => 1)),
      token_type_ids: tensor(ids.map(() => 0)),
    })
    const h = outputs.last_hidden_state.data as Float32Array
    const vector = new Float32Array(h.length / ids.length)
    for (let i = 0; i < h.length; i++) vector[i % vector.length] += h[i]
    const norm = Math.hypot(...vector)
    return vector.map((n) => n / norm)
  }
  const anchors = []
  for (const [label, s] of examples) anchors.push({ label, v: await embed(s) })
  return { embed, anchors }
}
let ready: ReturnType<typeof load> | undefined
export async function semantic(text: string) {
  const { embed, anchors } = await (ready ??= load())
  const v = await embed(text)
  const scores = anchors
    .map((a) => ({ label: a.label, score: v.reduce((s, x, i) => s + x * a.v[i], 0) }))
    .sort((a, b) => b.score - a.score)
  const top = scores[0]
  const label: Label =
    top.score >= 0.44 && top.score - scores.find((s) => s.label !== top.label)!.score > 0.04
      ? top.label
      : 'any'
  const args = filters.parse(
    label === 'hot' ? { min_spice: 3 } : label === 'gentle' ? { max_spice: 1 } : {},
  )
  return {
    proposal: {
      ...args,
      mode: /\b(order|get me|add|bring me)\b/.test(text) ? ('order' as const) : ('find' as const),
      quantity: undefined,
    },
    metrics: {
      model: 'MiniLM-L6-v2/int8',
      toolCall: false,
      semantic: true,
      tool: 'search_restaurants',
      label,
      similarity: Number(top.score.toFixed(3)),
      cost: 0,
    },
  }
}
