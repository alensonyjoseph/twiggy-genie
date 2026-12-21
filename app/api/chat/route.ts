import { NextRequest } from 'next/server'
import { z } from 'zod'
import { chat } from '../../../src/agent'
import { origin, token, user, body, reason, failure } from '../../../src/http'
export const runtime = 'nodejs'
export const maxDuration = 120
const input = z.object({
  message: z.string().trim().min(1).max(1000),
  dish: z.string().max(100).optional(),
  quantity: z.number().int().positive().max(99).optional(),
  operation: z.enum(['add', 'set', 'remove']).optional(),
  revision: z.number().int().optional(),
})
export async function POST(req: NextRequest) {
  try {
    origin(req)
    const owner = await user(req),
      key = token(req),
      action = input.parse(await body(req))
    const stream = new ReadableStream({
      async start(controller) {
        const emit = (event: string, data: unknown) => {
          if (!req.signal.aborted)
            controller.enqueue(new TextEncoder().encode(JSON.stringify({ event, data }) + '\n'))
        }
        try {
          await chat(owner, key, action, emit)
        } catch (e) {
          emit('error', reason(e))
        } finally {
          if (!req.signal.aborted) controller.close()
        }
      },
    })
    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (e) {
    return failure(e)
  }
}
