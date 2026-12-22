import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
// Apache-2.0. Pinned Xenova ONNX conversion of sentence-transformers/all-MiniLM-L6-v2.
const root =
  'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/'
mkdirSync('encoder', { recursive: true })
for (const [remote, name, sha] of [
  [
    'onnx/model_quantized.onnx',
    'encoder.onnx',
    'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
  ],
  ['vocab.txt', 'vocab.txt', '07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3'],
]) {
  const path = 'encoder/' + name
  const bytes = existsSync(path)
    ? readFileSync(path)
    : Buffer.from(await (await fetch(root + remote)).arrayBuffer())
  if (createHash('sha256').update(bytes).digest('hex') !== sha)
    throw Error('Check encoder download ' + name)
  if (!existsSync(path)) writeFileSync(path, bytes)
  console.log('Verified', name)
}
