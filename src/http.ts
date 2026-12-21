import { NextRequest, NextResponse } from 'next/server'
import { Problem, requireThat, identify } from './db'
import { ZodError } from 'zod'
export function origin(req: NextRequest) {
  const origin = req.headers.get('origin')
  requireThat(
    !origin || origin === (process.env.APP_ORIGIN || req.nextUrl.origin),
    'Origin rejected',
    403,
  )
}
export function token(req: NextRequest) {
  return (
    req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] ||
    req.cookies.get('tg')?.value ||
    ''
  )
}
export const user = (req: NextRequest) => identify(token(req))
export async function body(req: NextRequest, max = 32768) {
  requireThat(req.headers.get('content-type')?.includes('application/json'), 'Expected JSON', 415)
  const reader = req.body?.getReader()
  requireThat(reader, 'Empty request')
  const chunks: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n > max) {
      await reader.cancel()
      throw new Problem('Request too large', 413)
    }
    chunks.push(value)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new Problem('Invalid JSON')
  }
}
export function reason(e: unknown) {
  if (e instanceof Problem) return e.message
  if (e instanceof ZodError) return e.issues[0].path.join('.') + ' ' + e.issues[0].message
  return 'Service unavailable'
}
export function failure(e: unknown) {
  const status = e instanceof Problem ? e.status : e instanceof ZodError ? 400 : 500
  if (status === 500) console.error('Request failed', e instanceof Error ? e.name : 'unknown')
  return NextResponse.json(
    { error: reason(e) },
    { status, headers: status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {} },
  )
}
