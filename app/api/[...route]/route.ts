import { NextRequest, NextResponse } from 'next/server'
import { countUsage } from '../../../src/limits'
import { session } from '../../../src/accounts'
import { execute, updateProfile, group } from '../../../src/commerce'
import { pool, digest, Problem } from '../../../src/db'
import { origin, token, user, failure, body } from '../../../src/http'
import { inputs, type Tool } from '../../../src/tools'
export const runtime = 'nodejs'
type Context = { params: Promise<{ route: string[] }> }
export async function POST(req: NextRequest, ctx: Context) {
  try {
    origin(req)
    const path = (await ctx.params).route.join('/')
    const data = await body(req)
    if (['signup', 'login', 'eval/token'].includes(path)) {
      const ip =
        req.headers.get('x-vercel-forwarded-for') ||
        req.headers.get('x-forwarded-for') ||
        'loopback'
      await countUsage(path, ip, 60, path === 'eval/token' ? 120 : 24)
      await countUsage('account-day', 'all', 86400, 2000)
    }
    if (path === 'eval/token') return NextResponse.json({ token: await session('eval', data) })
    if (path === 'signup' || path === 'login' || path === 'logout') {
      const value = path === 'logout' ? '' : await session(path, data)
      if (!value) await pool().query('DELETE FROM sessions WHERE digest=$1', [digest(token(req))])
      const response = NextResponse.json({ ok: true })
      response.cookies.set('tg', value, {
        httpOnly: true,
        sameSite: 'strict',
        secure: (process.env.APP_ORIGIN || req.nextUrl.origin).startsWith('https:'),
        path: '/',
        maxAge: value ? 604800 : 0,
      })
      return response
    }
    const owner = await user(req)
    if (path === 'group') {
      await countUsage('group', owner, 60, 30)
      return NextResponse.json(await group(owner, data))
    }
    if (path === 'profile') return NextResponse.json(await updateProfile(owner, data))
    const key = path.split('/')[1] as Tool
    if (path === 'commerce/' + key && Object.hasOwn(inputs, key))
      return NextResponse.json(await execute(owner, key, data))
    throw new Problem('Unknown endpoint', 404)
  } catch (e) {
    return failure(e)
  }
}
export async function GET(req: NextRequest, ctx: Context) {
  try {
    const path = (await ctx.params).route.join('/')
    if (path === 'cities')
      return NextResponse.json(
        (await pool().query('SELECT DISTINCT city FROM restaurants ORDER BY city')).rows.map(
          (r) => r.city,
        ),
      )
    const owner = await user(req)
    if (path === 'profile')
      return NextResponse.json(
        (await pool().query('SELECT profile FROM accounts WHERE id=$1', [owner])).rows[0].profile,
      )
    if (path === 'orders')
      return NextResponse.json(
        (
          await pool().query(
            'SELECT id,placed,snapshot FROM orders WHERE owner=$1 ORDER BY placed DESC LIMIT 10',
            [owner],
          )
        ).rows,
      )
    throw new Problem('Unknown endpoint', 404)
  } catch (e) {
    return failure(e)
  }
}
