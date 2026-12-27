import { semantic } from './semantic'
import { z } from 'zod'
import { filters } from './catalogue'
import { countUsage } from './limits'
import { Problem, requireThat } from './db'
const suggestion = filters.extend({
  quantity: z.number().int().min(1).max(99).optional(),
  mode: z.enum(['find', 'order', 'swap']).optional(),
})
export async function interpret(text: string, owner: string) {
  if (!process.env.VERCEL || process.env.OPENROUTER_API_KEY) {
    try {
      const result = await propose(text, owner)
      if (result.metrics.toolCall) return result
    } catch {}
  }
  try {
    await countUsage('semantic', owner, 60, 20)
    return await semantic(text)
  } catch {
    console.error('Semantic model unavailable')
    return null
  }
}
async function propose(text: string, owner: string) {
  const endpoint = process.env.VERCEL ? 'https://openrouter.ai/api/v1' : process.env.MODEL_URL
  const model = process.env.VERCEL ? 'liquid/lfm-3-1.7b:free' : process.env.MODEL_NAME
  requireThat(endpoint && model, 'Configure a tool-calling model')
  const local = ['127.0.0.1', 'localhost'].includes(new URL(endpoint).hostname)
  const free = endpoint === 'https://openrouter.ai/api/v1' && model === 'liquid/lfm-3-1.7b:free'
  requireThat(
    (local && !process.env.VERCEL) || free,
    'Only a local or verified free model is allowed',
    503,
  )
  let key = process.env.MODEL_API_KEY
  if (free) {
    await countUsage('model-user', owner, 60, 6)
    await countUsage('model-day', 'all', 86400, 45)
    const catalogue = await fetch(endpoint + '/models', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    requireThat(catalogue.ok, 'Model price check unavailable', 503)
    const entry = (await catalogue.json()).data?.find((i: { id: string }) => i.id === model)
    requireThat(
      entry &&
        Number(entry.pricing?.request ?? 0) === 0 &&
        ['prompt', 'completion'].every((field) => ['0', 0].includes(entry.pricing?.[field])) &&
        !entry.pricing.varies_by_provider &&
        entry.supported_parameters?.includes('tools') &&
        Object.values(entry.pricing).every((p) => Number(p) === 0),
      'Free model unavailable',
      503,
    )
    key = process.env.OPENROUTER_API_KEY
    requireThat(key, 'Free key required')
  }
  const response = await fetch(endpoint + '/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(process.env.VERCEL ? 15000 : 90000),
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: 'Bearer ' + key } : {}),
    },
    body: JSON.stringify({
      model,
      ...(free
        ? { max_tokens: 1800, temperature: 0, tool_choice: 'required', provider: { max_price: { prompt: 0, completion: 0 }, require_parameters: true } }
        : { temperature: 0, max_tokens: 220 }),
      messages: [
        {
          role: 'system',
          content: free ? 'Call search_restaurants once to extract the food request. Use INR, minutes, spice 0-5 (spicy = min_spice 3). Only include explicit filters. allergens lists ingredients to avoid. Mild = max_spice 1. Use max_price for the rupee ceiling.' :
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
            parameters: z.toJSONSchema(free ? filters.pick({min_spice:true,max_spice:true,max_price:true,allergens:true,max_eta:true}) : suggestion, { target: 'draft-7', io: 'input' }),
          },
        },
      ],
    }),
  })
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))).error
    const known = String(error?.message ?? '').match(
      /verification|verify|payment|credits|ineligible|blocked|not available|not allowed|permission|access denied|not enabled|free tier|rate limit|unauthorized|invalid|unsupported|agreement|restricted|disabled/gi,
    )
    console.error(
      'Model HTTP status',
      response.status,
      String(error?.code || error?.type || '')
        .replace(/[^a-z_]/gi, '')
        .slice(0, 40),
      known,
    )
    throw new Problem('Model unavailable. Try again or use the menu.', 503)
  }
  const data = await response.json()
  const usage = data.usage
  const call = data.choices?.[0]?.message?.tool_calls?.[0]?.function
  const rates = process.env.INPUT_RATE && process.env.OUTPUT_RATE
  const cost =
    local || free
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
