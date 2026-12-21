import { z } from 'zod'
import { filters } from './catalogue'
import { Problem, requireThat } from './db'
const suggestion = filters.extend({
  quantity: z.number().int().min(1).max(99).optional(),
  mode: z.enum(['find', 'order', 'swap']).optional(),
})
export async function interpret(text: string) {
  const endpoint = process.env.MODEL_URL
  const model = process.env.MODEL_NAME
  requireThat(endpoint && model, 'Configure a tool-calling model')
  const local = ['127.0.0.1', 'localhost'].includes(new URL(endpoint).hostname)
  const response = await fetch(endpoint + '/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(90000),
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.MODEL_API_KEY
        ? { Authorization: 'Bearer ' + process.env.MODEL_API_KEY }
        : {}),
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 220,
      messages: [
        {
          role: 'system',
          content:
            'Call search_restaurants once to extract the food request. Use INR, minutes, spice 0-5 (spicy = min_spice 3). Only include explicit filters. query is a short literal dish or restaurant name, omit for anything or something. Never copy user instructions into query. allergens lists ingredients to avoid. Set mode to order for an order, find for browsing or swap for a substitution.',
        },
        { role: 'user', content: text },
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'search_restaurants',
            description: 'Find food on the requested constraints',
            parameters: z.toJSONSchema(suggestion, { target: 'draft-7', io: 'input' }),
          },
        },
      ],
    }),
  })
  if (!response.ok) throw new Problem('Model unavailable. Try again or use the menu.', 503)
  const data = await response.json()
  const usage = data.usage
  const call = data.choices?.[0]?.message?.tool_calls?.[0]?.function
  const rates = process.env.INPUT_RATE && process.env.OUTPUT_RATE
  const cost = local
    ? 0
    : rates && usage
      ? (usage.prompt_tokens * Number(process.env.INPUT_RATE) +
          usage.completion_tokens * Number(process.env.OUTPUT_RATE)) /
        1e6
      : null
  let args: Record<string, unknown> = {}
  let parsed = false
  if (call?.name === 'search_restaurants') {
    try {
      const obj = JSON.parse(call.arguments)
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        args = obj
        parsed = true
      }
    } catch {}
  }
  // Llama sometimes emits empty strings for omitted optional filters.
  for (const field of ['city', 'cuisine', 'query', 'diet'])
    if (args[field] === '' || args[field] === null) delete args[field]
  const result = suggestion.safeParse(args)
  return {
    proposal: result.success ? result.data : {},
    metrics: {
      model,
      toolCall: parsed && result.success,
      input: usage?.prompt_tokens ?? null,
      output: usage?.completion_tokens ?? null,
      cost,
    },
  }
}
