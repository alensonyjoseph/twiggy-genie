'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowUp,
  ArrowRight,
  ChefHat,
  MapPin,
  ShoppingBag,
  Plus,
  Minus,
  Settings2,
  LogOut,
  Check,
  Clock3,
  Trash2,
  LoaderCircle,
  ReceiptText,
} from 'lucide-react'
import type { Profile } from '../src/accounts'
import type { Item } from '../src/catalogue'
import type { outputs } from '../src/tools'
import type { z } from 'zod'
import './style.css'
type Cart = z.output<typeof outputs.view_cart>
type Order = z.output<typeof outputs.track_order>
type Message = { speaker: 'you' | 'genie'; text: string; tools?: string[] }
const prices = (n: number) => '₹' + n.toFixed(2)
const diets = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
  nonveg: 'Non-vegetarian',
}
async function request(path: string, data?: unknown) {
  const r = await fetch(
    '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : { cache: 'no-store' },
  )
  const json = await r.json()
  if (!r.ok) throw Error(json.error || 'Try again')
  return json
}
function Brand() {
  return (
    <div className="brand">
      <span>
        <ChefHat size={24} />
      </span>
      twiggy <em>genie</em>
    </div>
  )
}
function Account({
  profile,
  done,
  close,
}: {
  profile?: Profile
  done: () => void
  close: () => void
}) {
  const [signup, mode] = useState(true),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [cities, list] = useState<string[]>([])
  useEffect(() => {
    request('cities')
      .then(list)
      .catch((e) => warn(e.message))
  }, [])
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    warn('')
    const values = Object.fromEntries(new FormData(e.currentTarget))
    try {
      await request(profile ? 'profile' : signup ? 'signup' : 'login', {
        ...values,
        lat: values.lat ? Number(values.lat) : undefined,
        lng: values.lng ? Number(values.lng) : undefined,
        budget: Number(values.budget),
        allergens: String(values.allergens ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      })
      done()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="access">
      <section className="welcome">
        <Brand />
        <div>
          <p className="tag">YOUR FOOD ASSISTANT</p>
          <h1>
            What are you
            <br />
            in the mood <i>for?</i>
          </h1>
          <p>Tell Genie what you like, what to avoid and how much you want to spend.</p>
        </div>
        <small>Simulation only · No payments or real deliveries</small>
      </section>
      <form className="account" onSubmit={save}>
        <h2>
          {profile ? 'Delivery & preferences' : signup ? 'Create your account' : 'Welcome back'}
        </h2>
        {!profile && (
          <>
            <label>
              Email
              <input required type="email" name="email" autoComplete="email" />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={signup ? 'new-password' : 'current-password'}
                name="password"
                required
                minLength={10}
                placeholder="At least 10 characters"
              />
            </label>
          </>
        )}
        {signup && (
          <>
            <div className="pair">
              <label>
                City
                <select key={cities.length} required name="city" defaultValue={profile?.city || ''}>
                  <option value="">Choose city</option>
                  {cities.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Diet
                <select name="diet" defaultValue={profile?.diet}>
                  {Object.entries(diets).map(([d, v]) => (
                    <option value={d} key={d}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Delivery address
              <input
                name="address"
                defaultValue={profile?.address}
                required
                placeholder="Building, street and area"
              />
            </label>
            <details>
              <summary>Delivery coordinates (optional)</summary>
              <div className="pair">
                <label>
                  Latitude
                  <input
                    name="lat"
                    type="number"
                    step="any"
                    min="-90"
                    max="90"
                    defaultValue={profile?.lat}
                  />
                </label>
                <label>
                  Longitude
                  <input
                    name="lng"
                    type="number"
                    step="any"
                    min="-180"
                    max="180"
                    defaultValue={profile?.lng}
                  />
                </label>
              </div>
              <small>Without coordinates, ETA uses the centre of the city’s restaurants.</small>
            </details>
            <div className="pair">
              <label>
                Allergens
                <input
                  name="allergens"
                  defaultValue={profile?.allergens.join(', ')}
                  placeholder="Peanut, milk"
                />
              </label>
              <label>
                Budget (₹)
                <input
                  type="number"
                  min={1}
                  required
                  name="budget"
                  defaultValue={profile?.budget ?? 500}
                />
              </label>
            </div>
            {profile && <small>Saving your profile clears the current cart.</small>}
            {!cities.length && (
              <small>Waiting for the catalogue. Run the authorised seed before signing up.</small>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {profile ? 'Save changes' : signup ? 'Create account' : 'Sign in'}{' '}
          <ArrowRight size={18} />
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            warn('')
            if (profile) close()
            else mode(!signup)
          }}
        >
          {profile ? 'Back to chat' : signup ? 'Already registered? Sign in' : 'Create an account'}
        </button>
      </form>
    </main>
  )
}
export default function Page() {
  const [me, setMe] = useState<Profile | null>(),
    [settings, toggle] = useState(false),
    [cart, setCart] = useState<Cart>(),
    [text, write] = useState(''),
    [messages, setMessages] = useState<Message[]>([]),
    [busy, setBusy] = useState(false),
    [confirm, ask] = useState(false),
    [options, setOptions] = useState<Item[]>([]),
    [orderID, track] = useState(''),
    [order, setOrder] = useState<Order>(),
    [error, warn] = useState('')
  const log = useRef<HTMLDivElement>(null)
  async function refresh() {
    try {
      const p = await request('profile')
      setMe(p)
      toggle(false)
      setCart(await request('commerce/view_cart', {}))
      const previous = await request('orders')
      track(previous[0]?.id ?? '')
    } catch (e) {
      setMe((old) => old ?? null)
      if ((e as Error).message !== 'Sign in again') warn((e as Error).message)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' })
  }, [messages, options, confirm])
  useEffect(() => {
    if (!orderID) return
    const stream = new EventSource('/api/tracking?id=' + encodeURIComponent(orderID))
    stream.onmessage = (e) => {
      const next = JSON.parse(e.data)
      setOrder(next)
      if (['DELIVERED', 'CANCELLED'].includes(next.status)) stream.close()
    }
    return () => stream.close()
  }, [orderID])
  async function send(message: string, extra: Record<string, unknown> = {}) {
    if (!message.trim() || busy) return
    setBusy(true)
    write('')
    ask(false)
    setOptions([])
    warn('')
    setMessages((m) => [
      ...m,
      { speaker: 'you', text: message },
      { speaker: 'genie', text: '', tools: [] },
    ])
    const update = (change: (last: Message) => Message) =>
      setMessages((m) => [...m.slice(0, -1), change(m[m.length - 1])])
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, revision: cart?.revision, ...extra }),
      })
      if (!r.ok || !r.body) throw Error((await r.json()).error)
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
      let pending = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        pending += value
        const lines = pending.split('\n')
        pending = lines.pop()!
        for (const line of lines) {
          const { event, data } = JSON.parse(line)
          if (event === 'cart') setCart(data)
          if (event === 'tool') update((m) => ({ ...m, tools: [...(m.tools ?? []), data] }))
          if (event === 'options') setOptions(data)
          if (event === 'confirm') ask(true)
          if (event === 'order') track(data)
          if (event === 'reply' || event === 'error') update((m) => ({ ...m, text: m.text + data }))
        }
      }
    } catch (e) {
      update((m) => ({ ...m, text: (e as Error).message }))
    } finally {
      setBusy(false)
    }
  }
  if (me === undefined)
    return (
      <main className="loading">
        <Brand />
      </main>
    )
  if (!me || settings)
    return (
      <Account
        profile={me ?? undefined}
        done={() => {
          setMessages([])
          ask(false)
          setOptions([])
          void refresh()
        }}
        close={() => toggle(false)}
      />
    )
  const active = order && !['CANCELLED', 'DELIVERED'].includes(order.status)
  return (
    <main className="workspace">
      <header>
        <Brand />
        <span className="location">
          <MapPin size={16} />
          {me.city}
        </span>
        <div className="spacer" />
        <button onClick={() => toggle(true)} aria-label="Preferences">
          <Settings2 size={19} />
        </button>
        <button
          aria-label="Sign out"
          onClick={async () => {
            await request('logout', {})
            location.reload()
          }}
        >
          <LogOut size={18} />
        </button>
      </header>
      <div className="columns">
        <section className="chat">
          <div className="log" ref={log} aria-live="polite">
            {!messages.length && (
              <div className="intro">
                <p className="tag">ASK GENIE</p>
                <h1>
                  What sounds <i>good?</i>
                </h1>
                <p>Try a dish, a craving or a delivery time.</p>
                {[
                  'Order something spicy under ₹300 in 30 minutes',
                  'Show me mild dishes',
                  'Find a quick lunch',
                  ...(order ? ['My usual'] : []),
                ].map((s) => (
                  <button className="idea" key={s} onClick={() => send(s)}>
                    {s}
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <article key={i} className={m.speaker}>
                {m.speaker === 'genie' && <b>Genie</b>}
                {m.tools?.length ? (
                  <details>
                    <summary>{m.tools.length} tool calls</summary>
                    {m.tools.map((t, k) => (
                      <code key={k}>{t}</code>
                    ))}
                  </details>
                ) : null}
                <div>{m.text || <LoaderCircle className="spin" size={16} />}</div>
              </article>
            ))}
            {options.map((d) => (
              <button
                disabled={busy}
                key={d.id}
                className="idea"
                onClick={() => send('Add ' + d.name, { dish: d.id, revision: cart?.revision })}
              >
                <span>
                  {d.name}
                  <small>
                    {d.restaurant_name} · {d.eta} min · {prices(d.price)}
                  </small>
                </span>
                <Plus size={16} />
              </button>
            ))}
            {confirm && (
              <div className="actions">
                <button disabled={busy} className="primary" onClick={() => send('Yes')}>
                  Yes, confirm <Check size={16} />
                </button>
                <button disabled={busy} onClick={() => send('No')}>
                  No thanks
                </button>
              </div>
            )}
          </div>
          {order && (
            <div role="status" className="tracking">
              <Clock3 size={17} />
              <strong>{order.status.replaceAll('_', ' ')}</strong>
              <small>{prices(order.cart.total)}</small>
              {active && (
                <button disabled={busy} onClick={() => send('Cancel my order')}>
                  Cancel order
                </button>
              )}
            </div>
          )}
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault()
              void send(text)
            }}
          >
            <input
              aria-label="Message Genie"
              value={text}
              disabled={busy}
              placeholder="Ask Genie…"
              onChange={(e) => write(e.target.value)}
            />
            <button className="primary" aria-label="Send" disabled={busy || !text.trim()}>
              <ArrowUp size={20} />
            </button>
          </form>
          <small className="note">
            Simulation only · Check ingredient labels before confirming.
          </small>
        </section>
        <aside>
          <div className="title">
            <ShoppingBag size={21} />
            <h2>Your cart</h2>
          </div>
          <p className="delivery">{me.address}</p>
          <small>
            {me.lat === undefined ? 'ETA from city centre' : 'ETA to saved coordinates'}
          </small>
          <div className="chips">
            {[
              diets[me.diet],
              '₹' + me.budget + ' budget',
              ...me.allergens.map((a) => 'No ' + a),
            ].map((v, i) => (
              <span key={i}>{v}</span>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          {!cart?.items.length ? (
            <div className="empty">
              <ReceiptText size={33} />
              <p>Your cart is empty</p>
            </div>
          ) : (
            <>
              {cart.items.map((d) => (
                <div key={d.id} className="line">
                  <strong>{d.name}</strong>
                  <small>
                    {d.restaurant_name} · {d.eta} min
                  </small>
                  <small>
                    {d.allergens === null
                      ? 'Allergens unknown'
                      : d.allergens.length
                        ? 'Contains ' + d.allergens.join(', ')
                        : 'No allergens listed'}
                  </small>
                  <div className="actions">
                    {[d.quantity === 1 ? 'remove' : 'minus', 'count', 'plus'].map((t) =>
                      t === 'count' ? (
                        <span key={t}>{d.quantity}</span>
                      ) : (
                        <button
                          key={t}
                          aria-label={t + ' ' + d.name}
                          disabled={busy}
                          onClick={() =>
                            send(t + ' ' + d.name, {
                              dish: d.id,
                              operation: t === 'remove' ? 'remove' : 'set',
                              quantity: t === 'plus' ? d.quantity + 1 : Math.max(1, d.quantity - 1),
                              revision: cart.revision,
                            })
                          }
                        >
                          {t === 'remove' ? (
                            <Trash2 size={15} />
                          ) : t === 'plus' ? (
                            <Plus size={15} />
                          ) : (
                            <Minus size={15} />
                          )}
                        </button>
                      ),
                    )}
                    <div className="spacer" />
                    {prices(d.subtotal)}
                  </div>
                </div>
              ))}
              <div className="total">
                Total <b>{prices(cart.total)}</b>
              </div>
              <button disabled={busy} className="primary" onClick={() => send('Review cart')}>
                Review cart <ArrowRight size={16} />
              </button>
            </>
          )}
        </aside>
      </div>
    </main>
  )
}
