import { z } from 'zod'
import { compatible, paise } from './catalogue'
import { isDeepStrictEqual } from 'node:util'
import { tx, secret, digest, requireThat, type Conn } from './db'
import { catalogue, matches, quote, type Filters, type Line, type Item } from './catalogue'
import { inputs, outputs, type Tool } from './tools'
import { profile, type Profile } from './accounts'

async function change(db: Conn, owner: string, cart: Line[], constraints: Filters = {}) {
  await db.query('DELETE FROM approvals WHERE owner=$1', [owner])
  await db.query('UPDATE accounts SET cart=$2,revision=revision+1,context=$3 WHERE id=$1', [
    owner,
    JSON.stringify(cart),
    { constraints },
  ])
}
export async function updateProfile(owner: string, input: unknown) {
  const parsed = profile.parse(input)
  return tx(async (db) => {
    await db.query('UPDATE accounts SET profile=$2 WHERE id=$1', [owner, parsed])
    await change(db, owner, [])
    return parsed
  })
}
export function tighten(a: Filters, b: Filters): Filters {
  const diets = ['jain', 'veg', 'eggetarian', 'nonveg'] as const
  const strict = (d: Filters['diet']) => diets.indexOf(d ?? 'nonveg')
  return {
    diet: diets[Math.min(strict(a.diet), strict(b.diet))],
    veg: a.veg || b.veg,
    allergens: [...new Set([...(a.allergens ?? []), ...(b.allergens ?? [])])],
    max_price: Math.min(a.max_price ?? 1e6, b.max_price ?? 1e6),
    max_eta: Math.min(a.max_eta ?? 1e6, b.max_eta ?? 1e6),
  }
}
// A newly stated allergy must protect checkout even when the cart already exists.
export async function rememberSafety(owner: string, f: Filters) {
  return tx(async (db) => {
    const row = (await db.query('SELECT context FROM accounts WHERE id=$1 FOR UPDATE', [owner]))
      .rows[0]
    const before: Filters = row.context.constraints ?? {}
    if (!f.allergens?.length && !f.veg && !f.diet && !f.max_price && !f.max_eta) return before
    const merged = tighten(before, f)
    await db.query('DELETE FROM approvals WHERE owner=$1', [owner])
    await db.query(
      "UPDATE accounts SET context=jsonb_set(context-'pending','{constraints}',$2::jsonb) WHERE id=$1",
      [owner, JSON.stringify(merged)],
    )
    return merged
  })
}
async function track(db: Conn, owner: string, id: string, cancel: boolean) {
  const row = (
    await db.query(
      'SELECT *, extract(epoch FROM (clock_timestamp()-placed)) elapsed FROM orders WHERE owner=$1 AND id::text=$2 FOR UPDATE',
      [owner, id],
    )
  ).rows[0]
  requireThat(row, 'Order not found', 404)
  const stages = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
  const status = stages[Math.min(4, Math.max(0, Math.floor(Number(row.elapsed) / 15)))]
  if (cancel) {
    requireThat(status !== 'DELIVERED' || row.cancelled, 'Already delivered')
    await db.query('UPDATE orders SET cancelled=true WHERE id=$1', [row.id])
  }
  return {
    order_id: row.id,
    placed_at: row.placed.toISOString(),
    cart: row.snapshot,
    status: cancel || row.cancelled ? 'CANCELLED' : status,
  }
}
export async function execute<T extends Tool>(owner: string, name: T, raw: unknown) {
  requireThat(Object.hasOwn(inputs, name), 'Unknown tool')
  const result = await tx(async (db) => {
    const account = (await db.query('SELECT * FROM accounts WHERE id=$1 FOR UPDATE', [owner]))
      .rows[0]
    requireThat(account, 'No account', 401)
    const p: Profile = account.profile,
      cart: Line[] = account.cart,
      revision: number = account.revision
    const limits: Filters = account.context.constraints ?? {}
    if (name === 'track_order' || name === 'cancel_order')
      return track(db, owner, inputs.track_order.parse(raw).order_id, name === 'cancel_order')
    if (name === 'search_restaurants' || name === 'get_menu') {
      const f =
        name === 'get_menu' ? inputs.get_menu.parse(raw) : inputs.search_restaurants.parse(raw)
      const visible = (await catalogue(db, p))
        .filter((d) => matches(d, p, { ...f, ...tighten(limits, f) }))
        .sort(
          (a, b) =>
            b.rating - a.rating || a.eta - b.eta || a.price - b.price || a.id.localeCompare(b.id),
        )
      if ('restaurant_id' in f)
        return {
          restaurant_id: f.restaurant_id,
          dishes: visible.filter((d) => d.restaurant_id === f.restaurant_id),
        }
      const groups = new Map<string, Item[]>()
      for (const d of visible) {
        if (!groups.has(d.restaurant_id)) groups.set(d.restaurant_id, [])
        groups.get(d.restaurant_id)!.push(d)
      }
      return {
        restaurants: [...groups.values()].slice(0, f.limit ?? 120).map((dishes) => {
          const d = dishes[0]
          return {
            restaurant_id: d.restaurant_id,
            name: d.restaurant_name,
            cuisine: d.cuisine,
            rating: d.rating,
            eta: Math.min(...dishes.map((d) => d.eta)),
            dishes,
          }
        }),
      }
    }
    if (name === 'add_to_cart') {
      const a = inputs.add_to_cart.parse(raw)
      requireThat(
        a.expected_revision === undefined || a.expected_revision === revision,
        'Cart changed. Review it again.',
        409,
      )
      const next = cart.filter((l) => l.dish_id !== a.dish_id)
      const current = cart.find((l) => l.dish_id === a.dish_id)
      if (a.operation === 'swap') {
        const index = next.findIndex((l) => l.dish_id === a.replace_id)
        requireThat(index >= 0, 'Select an existing dish to replace')
        next.splice(index, 1)
      }
      if (a.operation === 'set' || a.operation === 'remove')
        requireThat(current, 'Dish not in cart')
      if (a.operation !== 'remove') {
        const quantity = a.quantity + (a.operation === 'set' ? 0 : (current?.quantity ?? 0))
        requireThat(quantity <= 99, 'Quantity too high')
        next.push({ dish_id: a.dish_id, quantity })
      }
      const constraints = next.length ? tighten(limits, a.constraints ?? {}) : {}
      const result = await quote(db, p, next, a.operation === 'remove' ? {} : constraints)
      await change(db, owner, next, constraints)
      return { ...result, revision: revision + 1 }
    }
    const snapshot = { ...(await quote(db, p, cart, name === 'view_cart' ? {} : limits)), revision }
    if (name === 'view_cart') {
      const budget = Math.min(p.budget, limits.max_price ?? Infinity)
      const minutes = (limits.max_eta ?? 1e6) < 1e6 ? limits.max_eta! : null
      const avoid = [...new Set([...p.allergens, ...(limits.allergens ?? [])])]
      const conflicts = snapshot.items
        .filter((i) => !compatible(i, p, limits))
        .map(
          (i) =>
            i.name +
            ' conflicts with diet or exclusions (' +
            (i.allergens?.join(', ') || i.kind) +
            ')',
        )
      if (snapshot.total > budget)
        conflicts.push('Over budget by ₹' + (snapshot.total - budget).toFixed(2))
      if (minutes !== null && snapshot.eta > minutes)
        conflicts.push('Beyond ' + minutes + ' minutes')
      const diet = tighten({ diet: p.diet }, limits).diet!
      return {
        ...snapshot,
        checks: {
          budget,
          minutes,
          avoid,
          diet: limits.veg && diet !== 'jain' ? 'veg' : diet,
          conflicts,
        },
      }
    }
    requireThat(cart.length, 'Cart is empty')
    async function issue(extra: boolean) {
      const key = secret()
      await db.query('DELETE FROM approvals WHERE owner=$1', [owner])
      const { rows } = await db.query(
        'INSERT INTO approvals(digest,owner,revision,snapshot,extra) VALUES($1,$2,$3,$4,$5) RETURNING expires',
        [digest(key), owner, revision, snapshot, extra],
      )
      return { confirmation_id: key, expires_at: rows[0].expires.toISOString() }
    }
    if (name === 'preview_order')
      return {
        ...snapshot,
        ...(await issue(false)),
        requires_extra_confirmation: snapshot.total > 2000,
      }
    const a = inputs.place_order.parse(raw)
    const approval = (
      await db.query(
        'DELETE FROM approvals WHERE owner=$1 AND digest=$2 AND revision=$3 AND expires>clock_timestamp() RETURNING *',
        [owner, digest(a.confirmation_id), revision],
      )
    ).rows[0]
    requireThat(
      approval && isDeepStrictEqual(approval.snapshot, snapshot),
      'Confirmation invalid or expired. Preview again.',
      409,
    )
    if (snapshot.total > 2000 && !approval.extra)
      return { status: 'EXTRA_CONFIRMATION_REQUIRED', cart: snapshot, ...(await issue(true)) }
    requireThat(!approval.extra || a.confirm_high_value, 'Explicit extra approval required')
    const order = (
      await db.query('INSERT INTO orders(owner,revision,snapshot) VALUES($1,$2,$3) RETURNING id', [
        owner,
        revision,
        snapshot,
      ])
    ).rows[0]
    await change(db, owner, [])
    return { status: 'PLACED', order_id: order.id, cart: snapshot }
  })
  return outputs[name].parse(result) as import('zod').output<(typeof outputs)[T]>
}
// A single-use capability allows one compatible addition, never checkout.
export async function group(owner: string, input: unknown) {
  const a = z
    .discriminatedUnion('action', [
      z.object({ action: z.literal('invite') }),
      z.object({ action: z.literal('menu'), code: z.string().regex(/^[a-f0-9]{64}$/) }),
      z.object({
        action: z.literal('add'),
        code: z.string().regex(/^[a-f0-9]{64}$/),
        dish_id: z.string().max(100),
      }),
    ])
    .parse(input)
  return tx(async (db) => {
    if (a.action === 'invite') {
      const code = secret()
      const r = await db.query(
        "UPDATE accounts SET context=jsonb_set(context,'{invite}',$2::jsonb) WHERE id=$1 AND jsonb_array_length(cart)>0",
        [owner, JSON.stringify({ hash: digest(code), until: Date.now() + 900000 })],
      )
      requireThat(r.rowCount, 'Start your cart first')
      return { code }
    }
    const host = (
      await db.query("SELECT * FROM accounts WHERE context->'invite'->>'hash'=$1 FOR UPDATE", [
        digest(a.code),
      ])
    ).rows[0]
    requireThat(
      host && host.context.invite.until > Date.now() && host.id !== owner,
      'Invite expired, used or belongs to you',
    )
    const guest: Profile = (await db.query('SELECT profile FROM accounts WHERE id=$1', [owner]))
      .rows[0].profile
    const p: Profile = host.profile,
      lines: Line[] = host.cart,
      f: Filters = host.context.constraints ?? {}
    requireThat(p.city === guest.city, 'Join from the same delivery city')
    const cart = await quote(db, p, lines, f)
    const choices = (await catalogue(db, p)).filter(
      (d) =>
        d.restaurant_id === cart.items[0].restaurant_id &&
        matches(d, p, f) &&
        matches(d, guest, {}) &&
        paise(d.price) + paise(cart.total) <= paise(Math.min(p.budget, f.max_price ?? Infinity)) &&
        (lines.find((l) => l.dish_id === d.id)?.quantity ?? 0) < 99,
    )
    if (a.action === 'menu')
      return {
        items: choices.map(({ id, name, price, allergens }) => ({ id, name, price, allergens })),
      }
    requireThat(
      choices.some((d) => d.id === a.dish_id),
      'That dish is unavailable for this group',
    )
    const current = lines.find((l) => l.dish_id === a.dish_id)
    if (current) current.quantity++
    else lines.push({ dish_id: a.dish_id, quantity: 1 })
    await quote(db, p, lines, f)
    await change(db, host.id, lines, f)
    return { ok: true }
  })
}
