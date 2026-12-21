import { NextRequest } from 'next/server'
import { user, failure } from '../../../src/http'
import { execute } from '../../../src/commerce'
export const runtime = 'nodejs'
export async function GET(req: NextRequest) {
  try {
    const owner = await user(req),
      args = { order_id: req.nextUrl.searchParams.get('id') }
    let order = await execute(owner, 'track_order', args)
    let stop = false
    const stream = new ReadableStream({
      cancel() {
        stop = true
      },
      async start(ctrl) {
        let last = ''
        try {
          for (let i = 0; i < 12 && !stop && !req.signal.aborted; i++) {
            if (i) order = await execute(owner, 'track_order', args)
            if (stop || req.signal.aborted) break
            if (last !== order.status)
              ctrl.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(order) + '\n\n'))
            last = order.status
            if (['CANCELLED', 'DELIVERED'].includes(last)) break
            await new Promise((resolve) => setTimeout(resolve, 2000))
          }
        } finally {
          if (!stop) ctrl.close()
        }
      },
    })
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (e) {
    return failure(e)
  }
}
