import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2, ChefHat, Clock3, Minus, Plus, ShoppingBag, X, XCircle } from 'lucide-react'
import { API_BASE_URL } from '../lib/api'

/* The page a guest's phone opens after scanning the table QR code. No login. */

interface MenuItem { id: number; name: string; type: string; price: number; regularPrice: number | null; contents: string | null }
interface Menu { restaurant: string; branch: string; table: string; happyHour: boolean; groups: { name: string; items: MenuItem[] }[] }
interface Line { productId: number; name: string; quantity: number; price: number; note: string | null }
interface GuestOrder { id: number; key: string; status: 'PENDING' | 'ACCEPTED' | 'REJECTED'; table: string; items: Line[]; total: number; rejectReason: string | null }

const money = (n: number) => 'Rs ' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(API_BASE_URL + '/public/menu/' + path, { ...init, headers: { 'Content-Type': 'application/json', Accept: 'application/json' } })
  } catch {
    throw new Error('No internet connection. Please try again.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error((data && (data.message as string)) || 'Something went wrong. Please call a waiter.')
  return data as T
}

export default function GuestMenu() {
  const token = useParams().token ?? ''
  const storeKey = `rp_guest_orders_${token}`
  const [menu, setMenu] = useState<Menu | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [group, setGroup] = useState<string | null>(null)
  const [cart, setCart] = useState<Record<number, number>>({})
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [showCart, setShowCart] = useState(false)
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [orders, setOrders] = useState<GuestOrder[]>([])
  const sections = useRef<Record<string, HTMLElement | null>>({})

  useEffect(() => {
    call<Menu>(encodeURIComponent(token)).then((m) => { setMenu(m); setGroup(m.groups[0]?.name ?? null) }).catch((e: Error) => setError(e.message))
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? '[]') as { id: number; key: string }[]
      Promise.all(saved.slice(-5).map((o) => call<GuestOrder>(`${encodeURIComponent(token)}/orders/${o.id}?key=${encodeURIComponent(o.key)}`).catch(() => null)))
        .then((list) => setOrders(list.filter((x): x is GuestOrder => !!x)))
    } catch { /* nothing saved */ }
  }, [token, storeKey])

  // Check waiting orders every few seconds
  const waiting = orders.filter((o) => o.status === 'PENDING')
  useEffect(() => {
    if (waiting.length === 0) return
    const t = setInterval(() => {
      Promise.all(orders.map((o) => o.status !== 'PENDING' ? o
        : call<GuestOrder>(`${encodeURIComponent(token)}/orders/${o.id}?key=${encodeURIComponent(o.key)}`).catch(() => o)))
        .then(setOrders)
    }, 5000)
    return () => clearInterval(t)
  }, [waiting.length, orders, token])

  const items = useMemo(() => new Map((menu?.groups ?? []).flatMap((g) => g.items).map((i) => [i.id, i])), [menu])
  const lines = Object.entries(cart).filter(([, q]) => q > 0).map(([id, q]) => ({ item: items.get(Number(id))!, q })).filter((l) => l.item)
  const count = lines.reduce((s, l) => s + l.q, 0)
  const total = lines.reduce((s, l) => s + l.q * l.item.price, 0)
  const setQty = (id: number, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(20, (c[id] ?? 0) + d)) }))

  const send = async () => {
    setSending(true)
    setSendError(null)
    try {
      const o = await call<GuestOrder>(`${encodeURIComponent(token)}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          items: lines.map((l) => ({ productId: l.item.id, quantity: l.q, note: notes[l.item.id]?.trim() || null })),
          guestName: name.trim() || null,
          note: note.trim() || null,
        }),
      })
      setOrders((os) => [...os, o])
      try {
        const saved = JSON.parse(localStorage.getItem(storeKey) ?? '[]') as { id: number; key: string }[]
        localStorage.setItem(storeKey, JSON.stringify([...saved, { id: o.id, key: o.key }].slice(-10)))
      } catch { /* private mode */ }
      setCart({}); setNotes({}); setNote(''); setShowCart(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setSendError((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  if (error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-stone-50 p-8 text-center">
        <XCircle className="size-12 text-red-500" />
        <p className="text-lg font-semibold text-stone-900">{error}</p>
      </div>
    )
  }
  if (!menu) return <div className="flex min-h-dvh items-center justify-center bg-stone-50 text-stone-500">Loading the menu…</div>

  return (
    <div className="min-h-dvh bg-stone-50 pb-28 text-stone-900">
      <header className="bg-gradient-to-br from-brand-700 to-brand-900 px-5 pb-5 pt-6 text-white">
        <div className="text-sm text-white/80">{menu.branch}</div>
        <h1 className="text-2xl font-bold">{menu.restaurant}</h1>
        <div className="mt-2 inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">Table {menu.table}</div>
        {menu.happyHour && <div className="mt-3 rounded-lg bg-amber-300 px-3 py-2 text-sm font-semibold text-amber-950">🎉 Happy hour now! Reduced prices are marked.</div>}
      </header>

      {orders.length > 0 && (
        <section className="space-y-2 px-4 pt-4" aria-label="Your orders">
          {orders.slice().reverse().map((o) => (
            <div key={o.id} className={`rounded-xl p-3 ring-1 ${o.status === 'ACCEPTED' ? 'bg-emerald-50 ring-emerald-200' : o.status === 'REJECTED' ? 'bg-red-50 ring-red-200' : 'bg-white ring-stone-200'}`}>
              <div className="flex items-center gap-2 font-semibold">
                {o.status === 'PENDING' && <><Clock3 className="size-5 text-amber-600" /> Waiting for a waiter to confirm…</>}
                {o.status === 'ACCEPTED' && <><ChefHat className="size-5 text-emerald-700" /> Confirmed. It's being prepared.</>}
                {o.status === 'REJECTED' && <><XCircle className="size-5 text-red-600" /> Not accepted</>}
              </div>
              {o.rejectReason && <p className="mt-1 text-sm text-red-800">{o.rejectReason}</p>}
              <p className="mt-1 text-sm text-stone-600">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')} · {money(o.total)}</p>
            </div>
          ))}
        </section>
      )}

      <nav className="sticky top-0 z-10 flex gap-2 overflow-x-auto bg-stone-50/95 px-4 py-3 backdrop-blur" aria-label="Menu groups">
        {menu.groups.map((g) => (
          <button key={g.name} type="button"
            onClick={() => { setGroup(g.name); sections.current[g.name]?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${group === g.name ? 'bg-brand-700 text-white' : 'bg-white text-stone-700 ring-1 ring-stone-200'}`}>
            {g.name}
          </button>
        ))}
      </nav>

      <main className="space-y-6 px-4">
        {menu.groups.map((g) => (
          <section key={g.name} ref={(el) => { sections.current[g.name] = el }} className="scroll-mt-16">
            <h2 className="mb-2 text-lg font-bold">{g.name}</h2>
            <div className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
              {g.items.map((i) => {
                const q = cart[i.id] ?? 0
                return (
                  <div key={i.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{i.name}</div>
                      {i.contents && <div className="text-xs text-stone-500">{i.contents}</div>}
                      <div className="mt-0.5 text-sm">
                        <b className={i.regularPrice ? 'text-emerald-700' : ''}>{money(i.price)}</b>
                        {i.regularPrice && <span className="ml-2 text-stone-400 line-through">{money(i.regularPrice)}</span>}
                      </div>
                    </div>
                    {q === 0 ? (
                      <button type="button" onClick={() => setQty(i.id, 1)} aria-label={`Add ${i.name}`}
                        className="rounded-full bg-brand-700 px-4 py-1.5 text-sm font-semibold text-white">Add</button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setQty(i.id, -1)} aria-label={`One less ${i.name}`} className="grid size-8 place-items-center rounded-full ring-1 ring-stone-300"><Minus className="size-4" /></button>
                        <span className="w-5 text-center font-semibold tabular-nums">{q}</span>
                        <button type="button" onClick={() => setQty(i.id, 1)} aria-label={`One more ${i.name}`} className="grid size-8 place-items-center rounded-full bg-brand-700 text-white"><Plus className="size-4" /></button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        <p className="pb-4 text-center text-xs text-stone-500">Prices before 13% VAT. Your waiter confirms every order.</p>
      </main>

      {count > 0 && !showCart && (
        <div className="fixed inset-x-0 bottom-0 p-4">
          <button type="button" onClick={() => setShowCart(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-brand-700 px-5 py-4 text-white shadow-lg">
            <span className="flex items-center gap-2 font-semibold"><ShoppingBag className="size-5" /> {count} item{count === 1 ? '' : 's'}</span>
            <span className="font-semibold">View order · {money(total)}</span>
          </button>
        </div>
      )}

      {showCart && (
        <div className="fixed inset-0 z-20 flex flex-col justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="Your order">
          <div className="max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-bold">Your order · Table {menu.table}</h2>
              <button type="button" onClick={() => setShowCart(false)} aria-label="Close" className="rounded-full p-2 hover:bg-stone-100"><X className="size-5" /></button>
            </div>
            <div className="divide-y divide-stone-100">
              {lines.map(({ item, q }) => (
                <div key={item.id} className="py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex-1"><div className="font-medium">{item.name}</div><div className="text-sm text-stone-500">{money(item.price)} each</div></div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setQty(item.id, -1)} aria-label={`One less ${item.name}`} className="grid size-8 place-items-center rounded-full ring-1 ring-stone-300"><Minus className="size-4" /></button>
                      <span className="w-5 text-center font-semibold">{q}</span>
                      <button type="button" onClick={() => setQty(item.id, 1)} aria-label={`One more ${item.name}`} className="grid size-8 place-items-center rounded-full bg-brand-700 text-white"><Plus className="size-4" /></button>
                    </div>
                  </div>
                  <input value={notes[item.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [item.id]: e.target.value }))} maxLength={120}
                    placeholder="Note, e.g. less spicy" className="mt-2 w-full rounded-lg border-stone-200 bg-stone-50 px-3 py-2 text-sm" />
                </div>
              ))}
            </div>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Your name (optional)"
              className="mt-3 w-full rounded-lg border-stone-200 px-3 py-2.5" />
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Anything else for the waiter? (optional)"
              className="mt-2 w-full rounded-lg border-stone-200 px-3 py-2.5" />
            {sendError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sendError}</p>}
            <button type="button" disabled={sending || count === 0} onClick={send}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 py-4 text-lg font-semibold text-white disabled:opacity-60">
              <CheckCircle2 className="size-5" /> {sending ? 'Sending…' : `Send order · ${money(total)}`}
            </button>
            <p className="mt-2 text-center text-xs text-stone-500">A waiter confirms it before it goes to the kitchen.</p>
          </div>
        </div>
      )}
    </div>
  )
}
