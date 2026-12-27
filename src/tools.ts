import { z } from 'zod'
import { display, filters, id } from './catalogue'
const quantity = z.number().int().min(1).max(99)
export const inputs = {
  search_restaurants: filters.extend({ limit: z.number().int().min(1).max(120).optional() }),
  get_menu: filters.extend({ restaurant_id: id }),
  add_to_cart: z.object({
    dish_id: id,
    quantity: quantity.default(1),
    operation: z.enum(['add', 'set', 'remove', 'swap']).default('add'),
    replace_id: id.optional(),
    constraints: filters.optional(),
    expected_revision: z.number().int().optional(),
  }),
  view_cart: z.object({}),
  preview_order: z.object({}),
  place_order: z.object({ confirmation_id: id, confirm_high_value: z.boolean().optional() }),
  track_order: z.object({ order_id: id }),
  cancel_order: z.object({ order_id: id }),
}
export type Tool = keyof typeof inputs
export const descriptions: Record<Tool, string> = {
  search_restaurants:
    'Find open restaurants and matching dishes. Prices in INR, ETA in minutes. Pass explicit dietary and allergy limits.',
  get_menu: 'Get eligible menu items by restaurant ID.',
  add_to_cart:
    'Add quantity, set exact quantity, remove a dish, or swap replace_id for dish_id. Pass request constraints. Changes invalidate the preview.',
  view_cart: 'Read the current cart and exact total.',
  preview_order:
    'Show the exact cart and obtain a short-lived confirmation_id. Await explicit user approval.',
  place_order:
    'After user approval use confirmation_id once. Over INR 2000 ask again after the challenge and send the replacement ID with confirm_high_value true.',
  track_order: 'Read the current simulated order status.',
  cancel_order: 'Cancel an active simulated order.',
}
const cart = z.object({
  items: z.array(display.extend({ quantity: z.number(), subtotal: z.number() })),
  total: z.number(),
  currency: z.literal('INR'),
  eta: z.number(),
  revision: z.number(),
  checks: z
    .object({
      budget: z.number(),
      minutes: z.number().nullable(),
      avoid: z.array(z.string()),
      diet: z.string(),
      conflicts: z.array(z.string()),
    })
    .optional(),
})
const preview = cart.extend({
  confirmation_id: id,
  expires_at: z.string(),
  requires_extra_confirmation: z.boolean(),
})
const order = z.object({
  order_id: id,
  status: z.enum(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
  cart,
  placed_at: z.string(),
})
export const outputs = {
  search_restaurants: z.object({
    restaurants: z.array(
      z.object({
        restaurant_id: id,
        name: id,
        rating: z.number(),
        eta: z.number(),
        cuisine: z.array(id),
        dishes: z.array(display),
      }),
    ),
  }),
  get_menu: z.object({ restaurant_id: id, dishes: z.array(display) }),
  add_to_cart: cart,
  view_cart: cart,
  preview_order: preview,
  place_order: z.object({
    status: z.enum(['PLACED', 'EXTRA_CONFIRMATION_REQUIRED']),
    order_id: id.optional(),
    confirmation_id: id.optional(),
    expires_at: z.string().optional(),
    cart,
  }),
  track_order: order,
  cancel_order: order,
}
