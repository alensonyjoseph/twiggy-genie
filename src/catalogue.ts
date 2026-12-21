import { z } from 'zod'
import { diet, money, type Profile } from './accounts'
import { requireThat, type Conn } from './db'
export const id = z.string().trim().min(1).max(100)
const coords = { lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }
const minute = z.number().int().min(0).max(1440)
export const restaurant = z.object({
  id,
  name: id,
  city: id,
  cuisine: z.array(id),
  rating: z.number().min(0).max(5),
  ...coords,
  centre: z.object(coords),
  open: z.boolean(),
  open_hours: z.string().optional(),
  price_band: z.number().optional(),
  hours: z.array(z.tuple([minute, minute])).optional(),
})
export const dish = z.object({
  id,
  restaurant_id: id,
  name: id,
  price: money,
  dish_rating: z.number().optional(),
  kind: z.enum(['veg', 'egg', 'meat']),
  jain: z.boolean(),
  allergens: z.array(id).nullable(),
  spice: z.number().int().min(0).max(5),
  prep: z.number().int().min(0).max(360),
})
export type Dish = z.infer<typeof dish>
type Restaurant = z.infer<typeof restaurant>
export const filters = z.object({
  query: id.optional(),
  cuisine: id.optional(),
  city: id.optional(),
  diet: diet.optional(),
  veg: z.boolean().optional(),
  allergens: z.array(id).max(50).optional(),
  max_price: money.optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta: z.number().positive().optional(),
  min_spice: z.number().min(0).max(5).optional(),
  max_spice: z.number().min(0).max(5).optional(),
})
export type Filters = z.infer<typeof filters>
export const display = dish.extend({
  veg_type: z.enum(['veg', 'nonveg', 'egg']),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  prep_minutes: z.number(),
  restaurant_name: id,
  cuisine: z.array(id),
  rating: z.number(),
  eta: z.number(),
  distance_km: z.number(),
  available: z.boolean(),
})
export type Item = z.infer<typeof display>
export const paise = (n: number) => Math.round(n * 100)
function allowed(kind: Dish['kind'], jain: boolean, d: Profile['diet']) {
  switch (d) {
    case 'veg':
      return kind === 'veg'
    case 'jain':
      return kind === 'veg' && jain
    case 'eggetarian':
      return kind !== 'meat'
    case 'nonveg':
      return true
  }
}
function allergens(input: string[]) {
  const tags = new Set<string>()
  for (const raw of input) {
    const clean = raw
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
    tags.add(clean)
    for (const [name, re] of Object.entries({
      peanut: /peanut|groundnut|ground nut|moongphali/,
      milk: /milk|dairy|lactose|paneer|casein|whey/,
      egg: /\beggs?\b/,
      soy: /\bsoya?(bean)?s?\b/,
      gluten: /gluten|wheat|barley|rye/,
      nuts: /almond|pistachio|cashew|walnut|hazelnut|pecan|\bnuts?\b/,
      shellfish: /prawn|shrimp|crab|shellfish/,
      sesame: /sesame|tahini/,
    }))
      if (re.test(clean)) tags.add(name)
    if (clean === 'nuts' || clean === 'nut') tags.add('peanut')
  }
  return tags
}
export function compatible(item: Dish, p: Profile, f: Filters) {
  if (
    !allowed(item.kind, item.jain, p.diet) ||
    !allowed(item.kind, item.jain, f.diet ?? 'nonveg') ||
    (f.veg && item.kind !== 'veg')
  )
    return false
  const avoid = allergens([...p.allergens, ...(f.allergens ?? [])])
  if (!item.allergens) return avoid.size === 0
  const contains = allergens(item.allergens)
  return ![...avoid].some((a) => contains.has(a))
}
function isOpen(r: Restaurant, now: Date) {
  const t = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440
  return (
    r.open &&
    (!r.hours ||
      r.hours.some(([start, end]) =>
        start <= end ? t >= start && t < end : t >= start || t < end,
      ))
  )
}
function km(r: Restaurant, p: Profile) {
  const rad = Math.PI / 180,
    a = (p.lat ?? r.centre.lat) * rad,
    b = r.lat * rad
  const h =
    Math.sin((a - b) / 2) ** 2 +
    Math.cos(a) * Math.cos(b) * Math.sin((((p.lng ?? r.centre.lng) - r.lng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)))
}
export async function catalogue(db: Conn, p: Profile, ids?: string[]) {
  const rows = (
    await db.query(
      'SELECT d.data AS dish, r.data AS restaurant FROM dishes d JOIN restaurants r ON r.id=d.restaurant WHERE lower(r.city)=lower($1) AND ($2::text[] IS NULL OR d.id=ANY($2)) FOR SHARE OF r,d',
      [p.city, ids ?? null],
    )
  ).rows
  const now = new Date()
  return rows.map(({ dish, restaurant: r }: { dish: Dish; restaurant: Restaurant }): Item => {
    const distance = km(r, p)
    return {
      ...dish,
      veg_type: dish.kind === 'meat' ? 'nonveg' : dish.kind,
      jain_friendly: dish.jain,
      spice_level: dish.spice,
      prep_minutes: dish.prep,
      restaurant_name: r.name,
      cuisine: r.cuisine,
      rating: r.rating,
      eta: dish.prep + Math.ceil(distance * 3),
      distance_km: Number(distance.toFixed(2)),
      available: isOpen(r, now),
    }
  })
}
export function matches(i: Item, p: Profile, f: Filters) {
  const includes = (s: string, t?: string) => !t || s.toLowerCase().includes(t.toLowerCase())
  return (
    i.available &&
    compatible(i, p, f) &&
    i.rating >= (f.min_rating ?? 0) &&
    i.spice >= (f.min_spice ?? 0) &&
    i.spice <= (f.max_spice ?? 5) &&
    i.eta <= (f.max_eta ?? Infinity) &&
    i.price <= Math.min(p.budget, f.max_price ?? Infinity) &&
    includes(i.cuisine.join(' '), f.cuisine) &&
    includes([i.name, i.restaurant_name, ...i.cuisine].join(' '), f.query) &&
    (!f.city || p.city.toLowerCase() === f.city.toLowerCase())
  )
}
export const line = z.object({ dish_id: id, quantity: z.number().int().min(1).max(99) })
export type Line = z.infer<typeof line>
export async function quote(db: Conn, p: Profile, cart: Line[], f: Filters = {}) {
  const items = cart.length
    ? await catalogue(
        db,
        p,
        cart.map((l) => l.dish_id),
      )
    : []
  const lines = cart.map((l) => {
    const item = items.find((i) => i.id === l.dish_id)
    requireThat(item && item.available, 'Restaurant closed or dish unavailable')
    requireThat(compatible(item, p, f), 'Diet or allergen restriction')
    requireThat(item.eta <= (f.max_eta ?? Infinity), 'Delivery time exceeds the requested limit')
    requireThat(item.restaurant_id === items[0].restaurant_id, 'Choose one restaurant per order')
    return { ...item, quantity: l.quantity, subtotal: (paise(item.price) * l.quantity) / 100 }
  })
  const total = lines.reduce((sum, l) => sum + paise(l.subtotal), 0) / 100
  requireThat(total <= Math.min(p.budget, f.max_price ?? Infinity), 'Total exceeds budget')
  return {
    items: lines,
    total,
    eta: Math.max(0, ...lines.map((i) => i.eta)),
    currency: 'INR' as const,
  }
}
