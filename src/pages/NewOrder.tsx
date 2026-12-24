import { useEffect, useMemo, useState } from 'react'
import { useBranchScope } from '../lib/branchScope'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Receipt, Search, Send, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { normalizeCustomer, normalizeOrder, normalizeProduct, type Customer, type Page, type Product } from '../lib/types'
import { formatMoney } from '../lib/format'
import { Button, Card, Chip, ErrorBanner, Input, Select, Spinner } from '../components/ui'
import { CapacityWarning, posNow, seatsAt, Stepper } from '../components/ordering'
import { useToast } from '../components/toast'
import { useBranches } from './Branches'
import { usePricing } from '../lib/promo'

interface TableStatus {
  id: number
  tableName: string
  capacity: number
  busy: boolean
}
interface Line {
  product: Product
  qty: number
  note: string
}
const TYPES = [
  { id: 'DINEIN', label: 'Dine-in' },
  { id: 'TAKEAWAY', label: 'Takeaway' },
  { id: 'DELIVERY', label: 'Delivery' },
]

/** Take an order from the admin panel, the same way a POS tablet does. It counts as terminal T1. */
export default function NewOrder() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { name } = useAuth()
  const branches = useBranches()
  const active = useMemo(() => (branches.data ?? []).filter((b) => b.isActive), [branches.data])

  const [branchId, setBranchId] = useState<number | null>(params.get('branch') ? Number(params.get('branch')) : null)
  // Happy hour prices, the same way the POS works them out
  const pricing = usePricing(branchId)
  const priceOf = (p: Product) => pricing.price(p)
  const [type, setType] = useState(params.get('type') ?? 'DINEIN')
  const [table, setTable] = useState(params.get('table') ?? '')
  const [guests, setGuests] = useState(2)
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [after, setAfter] = useState<'kitchen' | 'bill'>('kitchen')

  const [scope] = useBranchScope()
  useEffect(() => {
    // Default: the branch chosen in the bar at the top, else the first one
    if (branchId == null && active.length > 0)
      setBranchId(active.find((b) => String(b.id) === scope)?.id ?? active[0].id)
  }, [active, branchId, scope])

  const tables = useQuery({
    queryKey: ['table-status', branchId],
    enabled: branchId != null && type === 'DINEIN',
    queryFn: () => api<TableStatus[]>(`/tables/status/${branchId}`),
  })
  const freeTables = (tables.data ?? []).filter((t) => !t.busy)
  // A table that got taken meanwhile is dropped from the choice
  useEffect(() => {
    if (table && tables.data && !freeTables.some((t) => t.tableName === table)) setTable('')
  }, [tables.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const products = useQuery({
    queryKey: ['products', 'all-for-order'],
    queryFn: async () =>
      ((await api<Page<Record<string, unknown>[]>>('/products', { query: { page: 1, pageSize: 500 } })).data ?? [])
        .map(normalizeProduct)
        .filter((p) => p.isActive),
  })
  const groups = useMemo(() => [...new Set((products.data ?? []).map((p) => p.productGroup).filter(Boolean))].sort(), [products.data])
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (products.data ?? []).filter(
      (p) => (!group || p.productGroup === group) && (!q || p.name.toLowerCase().includes(q) || p.productGroup.toLowerCase().includes(q)),
    )
  }, [products.data, search, group])

  const customers = useQuery({
    queryKey: ['customers', 'all-for-bill'],
    queryFn: async () =>
      ((await api<Page<Record<string, unknown>[]>>('/customers/all', { query: { page: 1, pageSize: 500 } })).data ?? []).map(normalizeCustomer),
  })
  const matches = useMemo(() => {
    const q = customerName.trim().toLowerCase()
    if (q.length < 2 || customer) return []
    return (customers.data ?? []).filter((c) => c.isActive && (c.name.toLowerCase().includes(q) || c.phone.includes(q))).slice(0, 5)
  }, [customers.data, customerName, customer])

  const add = (p: Product) =>
    setLines((ls) => {
      const i = ls.findIndex((l) => l.product.id === p.id && !l.note)
      if (i >= 0) return ls.map((l, n) => (n === i ? { ...l, qty: l.qty + 1 } : l))
      return [...ls, { product: p, qty: 1, note: '' }]
    })
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)))
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const total = lines.reduce((s, l) => s + l.qty * priceOf(l.product), 0)

  const missing =
    branchId == null ? 'Choose a branch' : type === 'DINEIN' && !table ? 'Choose a table' : lines.length === 0 ? 'Add items from the menu' : null

  const place = useMutation({
    mutationFn: async (then: 'kitchen' | 'bill') => {
      setAfter(then)
      const time = posNow()
      const res = await api<Record<string, unknown>>('/orders', {
        method: 'POST',
        body: {
          branchId,
          orderType: type,
          tableNo: type === 'DINEIN' ? table : null,
          guest: type === 'DINEIN' ? guests : 0,
          customer: customer?.id ?? null,
          customerName: customer?.name ?? (customerName.trim() || null),
          employee: name ?? 'Admin',
          startDateTime: time,
          terminal: 'T1',
          orderItems: lines.map((l) => ({
            productId: l.product.id,
            quantity: l.qty,
            price: priceOf(l.product),
            itemName: l.product.name,
            time,
            employee: name ?? 'Admin',
            productType: l.product.type,
            modification: l.note.trim() || null,
          })),
        },
      })
      return { order: normalizeOrder(res), then }
    },
    onSuccess: ({ order, then }) => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['table-status'] })
      toast(`Order #${order.id} sent to the kitchen`)
      navigate(`/orders/${order.id}`, { state: { openBill: then === 'bill' } })
    },
    onError: () => tables.refetch(),
  })

  return (
    <>
      <Link to="/orders" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Orders
      </Link>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">New order</h1>
          <p className="text-sm text-slate-500">Goes to the kitchen display like a POS order. Numbered as terminal T1.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        {/* ------------------------------------------------ menu */}
        <Card className="p-4">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu" className="pl-9" aria-label="Search menu" />
          </div>
          {groups.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Menu group">
              <Chip selected={group === ''} onClick={() => setGroup('')}>All</Chip>
              {groups.map((g) => <Chip key={g} selected={group === g} onClick={() => setGroup(g)}>{g}</Chip>)}
            </div>
          )}
          {products.isLoading ? (
            <Spinner />
          ) : products.error ? (
            <ErrorBanner error={products.error} onRetry={() => products.refetch()} />
          ) : shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Nothing on the menu matches.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map((p) => {
                const inCart = lines.filter((l) => l.product.id === p.id).reduce((s, l) => s + l.qty, 0)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => add(p)}
                    className={`relative rounded-xl p-3 text-left ring-1 transition ${inCart ? 'bg-brand-50 ring-brand-300' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}
                  >
                    <div className="line-clamp-2 text-sm font-medium text-slate-900">{p.name}</div>
                    <div className="mt-1 text-sm text-slate-600 tabular-nums">{formatMoney(priceOf(p))}</div>
                    {inCart > 0 && (
                      <span className="absolute top-2 right-2 rounded-full bg-brand-600 px-2 text-xs font-semibold text-white">{inCart}</span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </Card>

        {/* ------------------------------------------------ ticket */}
        <Card className="flex flex-col p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
          <div className="space-y-3">
            {active.length > 1 && (
              <Select value={branchId ?? ''} onChange={(e) => { setBranchId(Number(e.target.value)); setTable('') }} aria-label="Branch">
                {active.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            )}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Order type">
              {TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={type === t.id}
                  onClick={() => setType(t.id)}
                  className={`rounded-md py-1.5 text-sm font-medium ${type === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {type === 'DINEIN' && (
              <div className="flex items-center gap-3">
                <Select value={table} onChange={(e) => setTable(e.target.value)} aria-label="Table" className="flex-1">
                  <option value="">{tables.isLoading ? 'Loading tables…' : freeTables.length ? 'Choose a free table' : 'No free tables'}</option>
                  {freeTables.map((t) => <option key={t.id} value={t.tableName}>{t.tableName} · {t.capacity} seats</option>)}
                </Select>
                <div className="flex items-center gap-1 text-sm text-slate-600">
                  <span>Guests</span>
                  <Stepper value={guests} min={1} max={99} onChange={setGuests} />
                </div>
              </div>
            )}
            {type === 'DINEIN' && table && <CapacityWarning guests={guests} seats={seatsAt(tables.data ?? [], table)} table={table} />}
            <div className="relative">
              {customer ? (
                <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm ring-1 ring-slate-200">
                  <span><b className="text-slate-900">{customer.name}</b> <span className="text-slate-500">{customer.phone}</span></span>
                  <button type="button" aria-label="Remove customer" onClick={() => { setCustomer(null); setCustomerName('') }} className="text-slate-400 hover:text-slate-700">
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={type === 'DINEIN' ? 'Customer (optional)' : 'Customer name or phone'}
                  aria-label="Customer"
                />
              )}
              {matches.length > 0 && (
                <div className="absolute z-10 mt-1 w-full divide-y divide-slate-100 rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
                  {matches.map((c) => (
                    <button key={c.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => setCustomer(c)}>
                      {c.name} <span className="text-slate-500">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="my-3 min-h-24 flex-1 divide-y divide-slate-100 overflow-y-auto border-y border-slate-100">
            {lines.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Tap items on the menu to add them.</p>
            ) : (
              lines.map((l, i) => (
                <div key={`${l.product.id}-${i}`} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">{l.product.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">{formatMoney(priceOf(l.product))} each</div>
                    </div>
                    <div className="text-sm font-medium text-slate-900 tabular-nums">{formatMoney(l.qty * priceOf(l.product))}</div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Stepper value={l.qty} min={1} max={99} onChange={(v) => setLine(i, { qty: v })} />
                    <Input
                      value={l.note}
                      onChange={(e) => setLine(i, { note: e.target.value })}
                      placeholder="Note for kitchen"
                      aria-label={`Note for ${l.product.name}`}
                      className="h-9 flex-1 text-sm"
                    />
                    <Button variant="ghost" className="px-2" aria-label={`Remove ${l.product.name}`} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}>
                      <Trash2 className="size-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          {place.error && <div className="mb-3"><ErrorBanner error={place.error} /></div>}
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-sm text-slate-600">{count} item{count === 1 ? '' : 's'} · before VAT</span>
            <span className="text-xl font-semibold text-slate-900 tabular-nums">{formatMoney(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!!missing} loading={place.isPending && after === 'kitchen'} onClick={() => place.mutate('kitchen')}>
              <Send className="size-4" /> Send to kitchen
            </Button>
            <Button disabled={!!missing} loading={place.isPending && after === 'bill'} onClick={() => place.mutate('bill')}>
              <Receipt className="size-4" /> Send &amp; bill
            </Button>
          </div>
          {missing && <p className="mt-2 text-center text-xs text-slate-500">{missing}</p>}
        </Card>
      </div>
    </>
  )
}
