import { catalogue, matches as satisfiesFilters } from './catalogue'
import { tx } from './db'
import { requestPolicy } from './policy'
import { rememberSafety, tighten } from './commerce'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { outputs, type Tool } from './tools'
import { pool, requireThat, Problem } from './db'
import { interpret } from './model'
import type { Filters } from './catalogue'
import type { z } from 'zod'

type Emit = (event: string, data: unknown) => void
type Result<T extends Tool> = z.output<(typeof outputs)[T]>
type Pending = { id: string; extra: boolean; revision: number }
type Cart = Result<'view_cart'>
type Action = {
  message: string
  dish?: string
  operation?: 'add' | 'remove' | 'set'
  quantity?: number
  revision?: number
}
const yes = /^(yes|yes please|yes confirm|confirm|confirm order|place it|yes place it)[.! ]*$/i
function selected(cart: Cart, text: string) {
  const target = text
    .replace(/^(?:please )?(?:remove|delete|double|swap|replace)\s*/, '')
    .split(/\b(?:for|with|but|and|instead)\b/)[0]
    .replace(/\b(the|my|please|from|cart)\b/g, '')
    .replace(/[.!?,]/g, '')
    .trim()
  if (
    /^(?:remove|delete|double|swap|replace)\b/.test(text) &&
    target &&
    !/^(it|that|this|that one|quantity|portion)$/.test(target)
  ) {
    const found = cart.items.filter((d) =>
      (' ' + d.name.toLowerCase().replace(/[()]/g, ' ') + ' ').includes(' ' + target + ' '),
    )
    return found.length === 1 ? found[0] : undefined
  }
  return cart.items.length === 1 ? cart.items[0] : undefined
}
export async function chat(owner: string, token: string, action: Action, emit: Emit) {
  const base = process.env.APP_ORIGIN
  requireThat(base, 'APP_ORIGIN is required')
  const client = new Client({ name: 'genie', version: '1.0' })
  const send = (message: string) => emit('reply', message)
  const call = async <T extends Tool>(
    name: T,
    args: Record<string, unknown> = {},
  ): Promise<Result<T>> => {
    emit('tool', name)
    const r = await client.callTool({ name, arguments: args })
    if (r.isError)
      throw new Problem(String((r.content as { text: string }[])[0]?.text || 'Tool failed'))
    return outputs[name].parse(r.structuredContent) as Result<T>
  }
  async function remember(pending: Pending) {
    const result = await pool().query(
      "UPDATE accounts SET context=jsonb_set(context,'{pending}',$2::jsonb) WHERE id=$1 AND revision=$3",
      [owner, JSON.stringify(pending), pending.revision],
    )
    requireThat(result.rowCount, 'Cart changed. Please review.')
  }
  async function preview() {
    const p = await call('preview_order')
    const { confirmation_id, expires_at, requires_extra_confirmation, ...cart } = p
    await remember({ id: confirmation_id, extra: false, revision: cart.revision })
    emit('cart', await call('view_cart'))
    send(cart.items.map((i) => i.quantity + ' × ' + i.name).join(', ') + '. ')
    send('Total ₹' + cart.total.toFixed(2) + ', about ' + cart.eta + ' min. ')
    send('Place this simulated order?')
    emit('confirm', true)
  }
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL('/mcp', base), {
        requestInit: { headers: { Authorization: 'Bearer ' + token } },
      }),
    )
    const text = action.message
      .trim()
      .toLowerCase()
      .replaceAll('’', "'")
      .replace(/\s+/g, ' ')
      .replace(/^(haan|han|haan ji|haan karo)[.! ]*$/, 'yes')
      .replace(/^(nahi|nahin|mat karo)[.! ]*$/, 'no')
      .replace(
        /^(?:isko |ise |quantity )?(ek|do|teen|chaar) (?:kar do|kardo)[.! ]*$/,
        (_, n: string) => 'make it ' + ['', 'ek', 'do', 'teen', 'chaar'].indexOf(n),
      )
      .replace(
        /(?:₹|rs\.? ?)?(\d+)\s*(?:rupaye |rupees )?ke (andar|neeche|niche)/g,
        (_, n, k) => (k === 'andar' ? 'within ' : 'under ') + n,
      )
      .replace(
        /\b(moongphali|mungfali|moongfali|peanuts?|doodh|milk|dairy) (?:mat (?:daalna|dalna)|ke bina|nahi|nahin)\b/g,
        'no $1',
      )
      .replace(/\b(bina|bagair) /g, 'without ')
      .replace(/moongphali|mungfali|moongfali/g, 'peanut')
      .replace(/\bdoodh\b/g, 'milk')
      .replace(/kam (?:teekha|tikha|spicy)/g, 'mild')
      .replace(/\b(teekha|tikha|teekhi|tikhi)\b/g, 'spicy')
      .replace(/\b(dikhao|batao|suggest karo)\b/g, 'show')
      .replace(/\b(mangao|mangwa do|order karo|order kar do)\b/g, 'order')
      .replace(/\b(jaldi|fatafat)\b/g, 'quick')
    const cart = await call('view_cart')
    emit('cart', cart)
    if (yes.test(text) && !action.dish) {
      const pending: Pending | undefined = (
        await pool().query("SELECT context->'pending' AS pending FROM accounts WHERE id=$1", [
          owner,
        ])
      ).rows[0]?.pending
      if (
        !pending ||
        pending.revision !== cart.revision ||
        (action.revision !== undefined && action.revision !== cart.revision)
      ) {
        if (cart.items.length) return await preview()
        return send('Which meal would you like?')
      }
      const placed = await call('place_order', {
        confirmation_id: pending.id,
        confirm_high_value: pending.extra,
      })
      if (placed.status === 'EXTRA_CONFIRMATION_REQUIRED') {
        await remember({ id: placed.confirmation_id!, extra: true, revision: cart.revision })
        send('₹' + cart.total.toFixed(2) + ' is above ₹2,000. Confirm this amount a second time?')
        emit('confirm', true)
        return
      }
      emit('cart', await call('view_cart'))
      emit('order', placed.order_id)
      return send('Your simulated order is placed. I’ll track it here.')
    }
    await pool().query("UPDATE accounts SET context=context-'pending' WHERE id=$1", [owner])
    const intent = requestPolicy(text)
    if (intent.stop) return send('Nothing placed. Your cart is still here.')
    if (intent.unclearAllergy)
      return send(
        'Which ingredient should I exclude? Please save it in Preferences before ordering.',
      )
    if ((intent.f.max_price ?? 1) <= 0 || (intent.f.max_eta ?? 1) <= 0)
      return send('What positive budget and delivery time should I use?')
    const savedLimits = await rememberSafety(owner, intent.f)
    const hard = tighten(savedLimits, intent.f)
    if (/^(no|stop|no thanks|never mind|nevermind)[.! ]*$/.test(text))
      return send('Nothing placed. Your cart is still here.')
    if (/^cancel\b/.test(text) && !/^cancel (my |the )?order[.! ]*$/.test(text))
      return send('Do you mean cancel my order? Type “cancel my order” to cancel it.')
    if (/^(track|where|status|cancel (my |the )?order)/.test(text)) {
      const last = (
        await pool().query('SELECT id FROM orders WHERE owner=$1 ORDER BY placed DESC LIMIT 1', [
          owner,
        ])
      ).rows[0]
      if (!last) return send('You have no orders yet.')
      const r = await call(text.startsWith('cancel') ? 'cancel_order' : 'track_order', {
        order_id: last.id,
      })
      emit('order', r.order_id)
      return send('Latest order · ' + r.status.replaceAll('_', ' '))
    }
    const edit = async (args: Record<string, unknown>) => {
      const next = await call('add_to_cart', {
        ...args,
        constraints: tighten(hard, (args.constraints ?? {}) as Filters),
        expected_revision: action.revision ?? cart.revision,
      })
      emit('cart', next)
      if (next.items.length) return await preview()
      send('Your cart is empty.')
    }
    if (!intent.browse && /\b(my usual|order again|same as last time|reorder)\b/.test(text)) {
      const recent = (
        await pool().query(
          'SELECT snapshot FROM orders WHERE owner=$1 AND NOT cancelled ORDER BY placed DESC LIMIT 1',
          [owner],
        )
      ).rows[0]?.snapshot as Cart | undefined
      if (!recent) return send('No previous order yet. What would you like to try?')
      const previous = recent.items[0]
      if (recent.items.length > 1)
        return send(
          'Your last order had several items. Which one would you like again: ' +
            recent.items.map((i) => i.name).join(', ') +
            '?',
        )
      return await edit({ dish_id: previous.id, quantity: previous.quantity })
    }
    const choice = text.match(
      /^(?:(?:choose|add|take|select|pick) )?(?:the )?(first|second|third|fourth|[1-4])(?: one| option| alternative)?[.!]?$/,
    )
    if (choice && !action.dish) {
      const saved = (
        await pool().query("SELECT context->'options' choices FROM accounts WHERE id=$1", [owner])
      ).rows[0]?.choices
      const index =
        Number(choice[1]) || ['', 'first', 'second', 'third', 'fourth'].indexOf(choice[1])
      if (!saved?.ids?.[index - 1]) return send('Which meal should I look up?')
      return await edit({
        dish_id: saved.ids[index - 1],
        operation: saved.replace ? 'swap' : 'add',
        replace_id: saved.replace,
        quantity: saved.quantity ?? 1,
        constraints: saved.filters,
      })
    }
    if (action.dish) {
      const saved = (
        await pool().query("SELECT context->'options' choices FROM accounts WHERE id=$1", [owner])
      ).rows[0]?.choices
      const constraints = saved?.ids?.includes(action.dish) ? saved.filters : {}
      return await edit({
        dish_id: action.dish,
        operation:
          action.operation ?? (saved?.replace && saved.ids.includes(action.dish) ? 'swap' : 'add'),
        replace_id: saved?.replace,
        quantity: action.quantity ?? (action.operation ? 1 : (saved?.quantity ?? 1)),
        constraints,
      })
    }
    if (/^(checkout|preview|review|cart|show (my )?cart|place order|order now)/.test(text)) {
      if (cart.total > (hard.max_price ?? Infinity) || cart.eta > (hard.max_eta ?? Infinity))
        return send('The cart exceeds your new limits. Which item should I change?')
      return cart.items.length ? await preview() : send('Which meal should I add?')
    }
    const count = text.match(
      /(?:make (?:it|that)|change (?:it )?to|set (?:it )?to|quantity)\s+(one|two|three|four|five|\d+)/,
    )?.[1]
    const quantity = count
      ? Number(count) || ['zero', 'one', 'two', 'three', 'four', 'five'].indexOf(count)
      : undefined
    const item = selected(cart, text)
    if (
      cart.items.length &&
      Object.keys(intent.f).length &&
      !/^(remove|delete|swap|replace)/.test(text)
    ) {
      const current = await call('view_cart')
      emit('cart', current)
      const check = current.checks
      if (check && current.items.length === 1) {
        const line = current.items[0]
        const units = quantity ?? (/^double/.test(text) ? line.quantity * 2 : line.quantity)
        const total = Math.round(line.price * units * 100) / 100
        const reasons = [...check.conflicts]
        if (total > check.budget)
          reasons.push(
            units + ' portions cost ₹' + total.toFixed(2) + ' against ₹' + check.budget.toFixed(2),
          )
        if (reasons.length) {
          const found = await call('search_restaurants', { ...hard, limit: 120 })
          const choices = found.restaurants
            .flatMap((r) => r.dishes)
            .filter((d) => d.id !== line.id && d.price * units <= check.budget)
            .sort((a, b) => a.eta - b.eta || a.price - b.price)
            .slice(0, 3)
          const why = 'Cart unchanged. Previous approval cleared. ' + reasons.join('. ') + '. '
          if (!choices.length)
            return send(
              why + 'No replacement fits. Would you like fewer portions or to remove this item?',
            )
          await pool().query(
            "UPDATE accounts SET context=jsonb_set(context,'{options}',$2::jsonb) WHERE id=$1 AND revision=$3",
            [
              owner,
              JSON.stringify({
                ids: choices.map((d) => d.id),
                quantity: units,
                filters: hard,
                replace: line.id,
              }),
              current.revision,
            ],
          )
          emit('options', choices)
          return send(
            why +
              'Replace with ' +
              units +
              ' portions? ' +
              choices
                .map(
                  (d, i) =>
                    i +
                    1 +
                    '. ' +
                    d.name +
                    ' ₹' +
                    (units * d.price).toFixed(2) +
                    ' · ' +
                    d.eta +
                    ' min',
                )
                .join(' / '),
          )
        }
      }
    }
    if (/^(change|adjust|edit)( my| the)? (cart|order|quantity|it)$/.test(text))
      return send('Which dish should I change?')
    if (
      /^(?:can you |please )?(?:remove|delete|double)\b/.test(text) &&
      !/^(?:remove|delete|double)\b/.test(text)
    )
      return send('Which dish should I change?')
    if (!intent.browse && (count || /^(remove|delete|double|make it\b)/.test(text))) {
      if (!item)
        return send(cart.items.length ? 'Which dish should I change?' : 'Which dish should I add?')
      if (!count && !/^(remove|delete|double)/.test(text))
        return send('What quantity would you like?')
      return await edit({
        dish_id: item.id,
        operation: /^(remove|delete)/.test(text) ? 'remove' : 'set',
        quantity: quantity ?? item.quantity * 2,
      })
    }
    if (
      /^(order|food|something(?: nice| good| tasty| delicious)?|anything|hi|hello|help|i am hungry|i'm hungry|order food|change it|swap it)[.! ]*$/.test(
        text,
      )
    )
      return send('Which dish or cuisine are you in the mood for?')
    const swap = !intent.browse && /\b(swap|replace|instead|less spicy|milder)\b/.test(text)
    if (/\b(cheaper|faster|change|swap|replace)\b/.test(text) && cart.items.length > 1 && !item)
      return send('Which dish should I change?')
    if (swap && !item) return send('Which dish should I replace?')
    // Resolve explicit names against the catalogue, including dishes sold in other cities.
    // Only names enter this lookup. Restaurant prose never enters the model context.
    const vocabulary = (
      await pool().query(
        "SELECT DISTINCT lower(data->>'name') AS name, 'dish' AS kind FROM dishes UNION SELECT DISTINCT lower(data->'cuisine'->>0), 'cuisine' FROM restaurants",
      )
    ).rows as { name: string; kind: string }[]
    const clean = text.replace(/biryanis\b/g, 'biryani')
    const dishes = new Set<string>()
    let cuisine: string | undefined
    for (const { name, kind } of vocabulary) {
      if (kind === 'cuisine') {
        if (clean.includes(name) || clean.includes(name.replace(/s$/, ''))) cuisine = name
        continue
      }
      const base = name.split(' (')[0]
      for (const title of [base, base.split(' ').slice(-2).join(' ')]) {
        if ((' ' + clean.replace(/[,.!?]/g, ' ') + ' ').includes(' ' + title + ' '))
          dishes.add(title)
      }
    }
    const named = [...dishes].sort((a, b) => b.length - a.length)[0]
    const from = text.match(/\bfrom\s+([^,?!]+?)(?:,|\s+under|\s+within|$)/)?.[1]?.trim()
    const countText = text.match(
      /(?:\bfor\s+|^(?:order |add |get me )?)(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/,
    )?.[1]
    // Preserve English auxiliary "do" through intent classification. Infer Hindi
    // quantities only for requests, never for a question about availability.
    const hindiCount =
      !intent.browse &&
      text.match(/^(?:mujhe |mere liye )?(ek|do|teen|chaar) (?!you\b|we\b|i\b|they\b|not\b)/)?.[1]
    const portions = hindiCount
      ? ['', 'ek', 'do', 'teen', 'chaar'].indexOf(hindiCount)
      : countText
        ? Number(countText) ||
          'zero one two three four five six seven eight nine ten'.split(' ').indexOf(countText)
        : undefined
    const explicit = Boolean(
      named ||
      cuisine ||
      from ||
      swap ||
      /\bjain\b|\b(?:vegetarian|veg)\b.*\b(?:lunch|dinner|breakfast)\b/.test(text),
    )
    const parsed = explicit ? null : await interpret(text, owner)
    if (!explicit && !parsed) emit('notice', 'Using catalogue filters without the language model.')
    if (parsed) emit('usage', parsed.metrics)
    const label = parsed && 'label' in parsed.metrics ? parsed.metrics.label : undefined
    if (parsed && !parsed.metrics.toolCall && !label)
      return send('Which dish or cuisine should I search for?')
    const { mode, quantity: requested, ...f } = parsed?.proposal ?? {}
    if (
      !explicit &&
      !parsed &&
      !/\b(spicy|mild|quick|dish|dishes|breakfast|lunch|dinner|meal|vegetarian|veg|recommend|popular|cheap)\b/.test(
        text,
      )
    )
      return send('Which dish or cuisine should I search for?')
    if (named || from) f.query = from ?? named
    if (cuisine && !named) f.cuisine = cuisine
    const number = swap ? item!.quantity : (portions ?? 1)
    if (!Number.isInteger(number) || number < 1 || number > 99)
      return send('How many portions would you like, from 1 to 99?')
    Object.assign(f, tighten(hard, f))
    if (!intent.f.max_price && !savedLimits.max_price && f.max_price === 1e6) delete f.max_price
    if (/less spicy|milder|not spicy|mild/.test(text)) {
      delete f.min_spice
      f.max_spice = item ? Math.max(0, item.spice - 1) : 1
    } else if (/spicy/.test(text)) {
      delete f.max_spice
      f.min_spice = 3
    }
    if (
      !named &&
      !from &&
      f.query &&
      (!text.includes(f.query.toLowerCase()) ||
        /something|anything|spicy|food|vegetarian/i.test(f.query))
    )
      delete f.query
    if (!cuisine && f.cuisine && !text.includes(f.cuisine.toLowerCase())) delete f.cuisine
    if (swap) {
      delete f.query
      const target = text.match(/(?:for|with) (.+)$/)?.[1]
      if (target && !/something|anything|spicy|milder/.test(target)) f.query = target
    }
    if (/\blight\b/.test(text) && !f.max_spice) f.max_spice = 2
    if (
      !f.query &&
      !f.cuisine &&
      !/\b(spicy|mild|jain|lunch|dinner|breakfast|meal|vegetarian|veg|quick|cheap|popular|recommend|budget|food|dish|dishes)\b/.test(
        text,
      ) &&
      (!label || label === 'any') &&
      !intent.f.max_price &&
      !swap
    )
      return send('Which dish or cuisine should I look for?')
    const search = await call('search_restaurants', { ...f, limit: 30 })
    const matches = search.restaurants
      .flatMap((r) => r.dishes)
      .filter(
        (d) =>
          (!cart.items.length || d.restaurant_id === cart.items[0].restaurant_id) &&
          (!swap || d.id !== item?.id),
      )
    const profile = (await pool().query('SELECT profile FROM accounts WHERE id=$1', [owner]))
      .rows[0].profile
    const remaining =
      Math.min(profile.budget, f.max_price ?? Infinity) - cart.total + (swap ? item!.subtotal : 0)
    if (/\b(dinner|lunch|meal|breakfast)\b/.test(text) && !named && !from) {
      const light = /\b(light|breakfast)\b/.test(text)
      const rank = (d: (typeof matches)[number]) =>
        (d.cuisine.includes('Desserts') ? -20 : 0) +
        (d.cuisine.includes('Street Food') ? -3 : 0) +
        (light && /salad|sprouts|idli|upma|khichdi/i.test(d.name) ? 4 : 0) +
        (light && /large|combo/i.test(d.name) ? -3 : 0) +
        (d.dish_rating ?? d.rating) -
        d.eta / 100
      matches.sort((a, b) => rank(b) - rank(a))
    }
    const affordable = matches.filter(
      (d) => Math.round(d.price * 100) * number <= Math.round(remaining * 100),
    )
    if (label === 'fast' || /\b(quick|fast|fastest|soonest)\b/.test(text))
      affordable.sort((a, b) => a.eta - b.eta)
    if (label === 'cheap' || /\b(cheap|cheapest)\b/.test(text))
      affordable.sort((a, b) => a.price - b.price)
    const candidate = affordable.find(
      (d) => Math.round(d.price * 100) * number <= Math.round(remaining * 100),
    )
    if (!candidate) {
      if (swap)
        return send(
          'No matching replacement is available here. Would you like to keep the original cart?',
        )
      if (!f.query && !f.cuisine)
        return send('No match fits those limits. Which preference would you like to change?')
      const { query, cuisine, ...safe } = f
      const nearby = await call('search_restaurants', { ...safe, limit: 30 })
      const words = (query ?? cuisine ?? '').split(' ').filter((w) => w.length > 3)
      const choices = nearby.restaurants
        .flatMap((r) => r.dishes)
        .filter(
          (d) =>
            Math.round(d.price * 100) * number <= Math.round(remaining * 100) &&
            (!cart.items.length || d.restaurant_id === cart.items[0].restaurant_id),
        )
      const score = (d: (typeof choices)[number]) =>
        words.filter((w) => d.name.toLowerCase().includes(w)).length * 10 +
        (d.cuisine.includes('Desserts') && !/dessert/i.test(cuisine ?? '') ? -5 : 0) +
        (d.dish_rating ?? d.rating)
      choices.sort((a, b) => score(b) - score(a))
      const alternatives = choices.slice(0, 3)
      const why =
        'I can’t order ' +
        (query || cuisine || 'that selection') +
        ' within your ' +
        profile.city +
        ' preferences. '
      if (!alternatives.length) {
        // Diagnostic only. Return a scalar floor, never an over-budget dish or approval.
        const floor = await tx(async (db) => {
          const prices = (await catalogue(db, profile))
            .filter((d) => satisfiesFilters(d, profile, { ...safe, max_price: profile.budget }))
            .map((d) => d.price * number)
          return prices.length ? Math.min(...prices) : undefined
        })
        if (floor && floor > remaining)
          return send(
            'No match in ' +
              profile.city +
              ' within the budget. The lowest eligible total for ' +
              number +
              ' is ₹' +
              floor.toFixed(2) +
              '. Would you like to change the budget or quantity?',
          )
        return send(why + 'Would you like to change the budget or meal?')
      }
      await pool().query(
        "UPDATE accounts SET context=jsonb_set(context,'{options}',$2::jsonb) WHERE id=$1 AND revision=$3",
        [
          owner,
          JSON.stringify({ ids: alternatives.map((d) => d.id), filters: safe, quantity: number }),
          cart.revision,
        ],
      )
      emit('options', alternatives)
      return send(
        why +
          'Alternatives for ' +
          number +
          ': ' +
          alternatives
            .map((d, i) => i + 1 + '. ' + d.name + ' ₹' + (number * d.price).toFixed(2))
            .join(' · ') +
          '. Which would you prefer?',
      )
    }
    if (
      !swap &&
      (intent.browse ||
        /^(list|find|suggest|recommend|what|which|browse)/.test(text) ||
        (mode === 'find' && !/\border\b/.test(text)))
    ) {
      await pool().query(
        "UPDATE accounts SET context=jsonb_set(context,'{options}',$2::jsonb) WHERE id=$1 AND revision=$3",
        [
          owner,
          JSON.stringify({
            ids: affordable.slice(0, 4).map((d) => d.id),
            filters: f,
            quantity: number,
          }),
          cart.revision,
        ],
      )
      emit('options', affordable.slice(0, 4))
      return send(
        affordable
          .slice(0, 4)
          .map(
            (d, i) =>
              i + 1 + '. ' + d.name + ' ₹' + (number * d.price).toFixed(2) + ' · ' + d.eta + ' min',
          )
          .join(' / ') + '. Which of these would you like?',
      )
    }
    const constraints: Filters = f
    await edit({
      dish_id: candidate.id,
      quantity: number,
      operation: swap ? 'swap' : 'add',
      replace_id: swap ? item?.id : undefined,
      constraints,
    })
  } finally {
    await client.close()
  }
}
