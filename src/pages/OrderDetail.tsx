import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRightLeft, Ban, CheckCheck, Combine, Eye, Plus, Receipt, Search, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { normalizeCustomer, normalizeOrder, normalizeProduct, tablesLabel, type Order, type OrderItem, type Page } from '../lib/types'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { ticketNumber } from '../lib/ticket'
import { Badge, Button, Card, Chip, ConfirmDialog, ErrorBanner, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { CapacityWarning, posNow, seatsAt, Stepper } from '../components/ordering'
import { maxRedeemable, useLoyaltySettings, type LoyaltyBalance } from '../lib/loyalty'
import { usePricing } from '../lib/promo'
import { ORDER_TYPE_LABEL, OrderStatusBadge, KitchenBadge } from './Orders'

const VAT_RATE = 0.13
const PAYMENT_MODES = ['Cash', 'Credit', 'Mobile Payment', 'Credit Card', 'Complimentary']
const DISCOUNTS = [0, 5, 10, 15, 20]
const VOID_REASONS = ['Customer changed mind', 'Wrong item entered', 'Out of stock', 'Taking too long']

/** "dd-MM-yyyy HH:mm:ss" in the restaurant's local time, as the POS sends it. */

/**
 * One order, with everything the POS and the kitchen display can do: mark items seen
 * or done, void items, add items, move table / change guests, cancel, and bill.
 */
export default function OrderDetail() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const order = useQuery({
    queryKey: ['order', id],
    queryFn: async () => normalizeOrder(await api<Record<string, unknown>>(`/orders/${id}`)),
  })
  const [voiding, setVoiding] = useState<OrderItem | null>(null)
  const [adding, setAdding] = useState(false)
  const [moving, setMoving] = useState(false)
  const [merging, setMerging] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  // Arriving from "Send & bill" on the new-order page opens the bill straight away
  const [billing, setBilling] = useState(!!(location.state as { openBill?: boolean } | null)?.openBill)
  useEffect(() => {
    if ((location.state as { openBill?: boolean } | null)?.openBill) navigate(location.pathname, { replace: true, state: null })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [cancelling, setCancelling] = useState(false)

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['order', id] })
    qc.invalidateQueries({ queryKey: ['orders'] })
    qc.invalidateQueries({ queryKey: ['table-status'] })
  }

  const kitchen = useMutation({
    mutationFn: (v: { action: 'seen' | 'done'; detailIds: number[] }) =>
      api(`/orders/${id}/kitchen`, { method: 'POST', body: v }),
    onSuccess: (_, v) => {
      refresh()
      toast(v.action === 'done' ? 'Marked as done' : 'Marked as preparing')
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const cancel = useMutation({
    mutationFn: () => api(`/orders/update/cancel/${id}`),
    onSuccess: () => {
      refresh()
      setCancelling(false)
      toast('Order cancelled')
    },
    onError: (e) => toast(e.message, 'error'),
  })

  if (order.isLoading) return <Spinner />
  if (order.error) return <ErrorBanner error={order.error} onRetry={() => order.refetch()} />
  const o = order.data!
  const open = !o.isBilled && !o.isCancelled
  const dineIn = o.orderType === 'DINEIN'
  const liveItems = o.items.filter((i) => !i.isVoid && i.quantity > 0)
  const kitchenOpen = liveItems.filter((i) => !i.done && i.kitchenStatus !== 'Billed' && i.kitchenStatus !== 'Cancelled')

  return (
    <>
      <Link to="/orders" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> All orders
      </Link>
      <PageHeader
        title={dineIn ? `Table ${tablesLabel(o) || '—'} · Order #${o.id}` : `Order #${o.id}`}
        description={[
          formatUtcDateTime(o.orderPlacedTime),
          ORDER_TYPE_LABEL[o.orderType] ?? o.orderType,
          o.mergedTables.length > 0 && `Tables ${tablesLabel(o)}`,
          o.customerName,
          dineIn && o.guest ? `${o.guest} guests` : null,
          o.branchName,
          o.terminal && `Terminal ${o.terminal}`,
          o.employee && `By ${o.employee}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={o.status} billed={o.isBilled} cancelled={o.isCancelled} mergedInto={o.mergedInto} />
            {o.mergedInto && (
              <Link to={`/orders/${o.mergedInto}`} className="text-sm font-medium text-brand-700 hover:underline">
                Open order #{o.mergedInto}
              </Link>
            )}
            {o.invoiceNumber && <Badge tone="slate">Bill {o.invoiceNumber}</Badge>}
            {o.partBilled && <Badge tone="amber">Part billed</Badge>}
            {open && (
              <>
                {dineIn && (
                  <Button variant="secondary" onClick={() => setMoving(true)}>
                    <ArrowRightLeft className="size-4" /> Move table
                  </Button>
                )}
                {dineIn && (
                  <Button variant="secondary" onClick={() => setMerging(true)}>
                    <Combine className="size-4" /> Merge table
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setAdding(true)}>
                  <Plus className="size-4" /> Add items
                </Button>
                <Button variant="secondary" onClick={() => setCancelling(true)}>
                  <Ban className="size-4 text-red-600" /> Cancel order
                </Button>
                <Button onClick={() => setBilling(true)} disabled={liveItems.length === 0}>
                  <Receipt className="size-4" /> {o.partBilled ? 'Bill the rest' : 'Bill'}
                </Button>
              </>
            )}
          </div>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="font-semibold text-slate-900">Items</h2>
          {!o.isCancelled && kitchenOpen.length > 0 && (
            <div className="flex gap-2">
              {kitchenOpen.some((i) => !i.seen) && (
                <Button
                  variant="secondary"
                  loading={kitchen.isPending && kitchen.variables?.action === 'seen'}
                  onClick={() => kitchen.mutate({ action: 'seen', detailIds: [] })}
                >
                  <Eye className="size-4" /> Mark all preparing
                </Button>
              )}
              <Button
                loading={kitchen.isPending && kitchen.variables?.action === 'done'}
                onClick={() => kitchen.mutate({ action: 'done', detailIds: [] })}
              >
                <CheckCheck className="size-4" /> All done
              </Button>
            </div>
          )}
        </div>
        <Table
          head={
            <>
              <Th>Item</Th>
              <Th>Ticket</Th>
              <Th>Kitchen</Th>
              <Th className="text-right">Qty</Th>
              <Th className="text-right">Price</Th>
              <Th className="text-right">Amount</Th>
              <Th className="text-right">Actions</Th>
            </>
          }
        >
          {o.items.map((i) => {
            const canKitchen = !o.isCancelled && !i.isVoid && !i.done && i.kitchenStatus !== 'Billed' && i.kitchenStatus !== 'Cancelled'
            return (
              <tr key={i.id} className={i.isVoid ? 'text-slate-400' : ''}>
                <Td className={i.isVoid ? 'line-through' : 'font-medium text-slate-900'}>
                  {i.name}
                  {i.modification && <div className="text-xs font-normal text-amber-700">{i.modification}</div>}
                </Td>
                <Td className="text-xs">{i.kotId ? ticketNumber('KOT', o.branchCode, o.terminal, i.kotId) : i.botId ? ticketNumber('BOT', o.branchCode, o.terminal, i.botId) : '—'}</Td>
                <Td>
                  <KitchenBadge item={i} />
                </Td>
                <Td className="text-right tabular-nums">{i.quantity}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.price)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.quantity * i.price)}</Td>
                <Td className="text-right whitespace-nowrap">
                  {canKitchen && !i.seen && (
                    <Button variant="ghost" className="px-2" title="Mark preparing (seen by the kitchen)" aria-label={`Mark ${i.name} preparing`}
                      onClick={() => kitchen.mutate({ action: 'seen', detailIds: [i.id] })}>
                      <Eye className="size-4" />
                    </Button>
                  )}
                  {canKitchen && (
                    <Button variant="ghost" className="px-2" title="Done" aria-label={`Mark ${i.name} done`}
                      onClick={() => kitchen.mutate({ action: 'done', detailIds: [i.id] })}>
                      <CheckCheck className="size-4 text-emerald-600" />
                    </Button>
                  )}
                  {open && !i.isVoid && i.quantity > 0 && (
                    <Button variant="ghost" className="px-2" title="Void (remove)" aria-label={`Void ${i.name}`} onClick={() => setVoiding(i)}>
                      <Trash2 className="size-4 text-red-600" />
                    </Button>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
        <div className="flex justify-between border-t border-slate-100 p-4 text-base font-semibold text-slate-900">
          <span>Order total (before VAT)</span>
          <span className="tabular-nums">{formatMoney(o.total)}</span>
        </div>
      </Card>

      {o.voids.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 text-sm font-semibold text-slate-500 uppercase">Voided items</h2>
          <Card>
            <Table
              head={
                <>
                  <Th>Item</Th>
                  <Th className="text-right">Qty</Th>
                  <Th>Reason</Th>
                  <Th>By</Th>
                  <Th>When</Th>
                  <Th className="text-right">Value</Th>
                </>
              }
            >
              {o.voids.map((v) => (
                <tr key={v.id}>
                  <Td className="font-medium text-slate-900">{v.productName}</Td>
                  <Td className="text-right tabular-nums">{v.voidedQuantity}</Td>
                  <Td className="max-w-64 truncate">{v.reason || '—'}</Td>
                  <Td>{v.voidedBy || '—'}</Td>
                  <Td>{formatUtcDateTime(v.createdAt)}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(v.refundAmount)}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}

      {voiding && <VoidModal order={o} item={voiding} onClose={() => setVoiding(null)} onDone={refresh} />}
      {adding && <AddItemsModal order={o} onClose={() => setAdding(false)} onDone={refresh} />}
      {moving && <MoveModal order={o} onClose={() => setMoving(false)} onDone={refresh} />}
      {merging && <MergeModal order={o} onClose={() => setMerging(false)} onDone={refresh} />}
      {billing && <BillModal order={o} onClose={() => setBilling(false)} onDone={refresh} />}
      <ConfirmDialog
        open={cancelling}
        title={`Cancel order #${o.id}?`}
        message="All items are removed from the kitchen and the table becomes free. This can't be undone."
        confirmLabel="Cancel order"
        danger
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
        onClose={() => setCancelling(false)}
      />
    </>
  )
}

// ---------------------------------------------------------------- void

function VoidModal({ order, item, onClose, onDone }: { order: Order; item: OrderItem; onClose: () => void; onDone: () => void }) {
  const { name } = useAuth()
  const toast = useToast()
  // The server voids by product across the order: allow up to the total of that product
  const max = order.items.filter((i) => !i.isVoid && i.productId === item.productId).reduce((s, i) => s + i.quantity, 0)
  const [qty, setQty] = useState(1)
  const [reason, setReason] = useState(VOID_REASONS[0])
  const save = useMutation({
    mutationFn: () =>
      api('/orders/items/void', {
        method: 'PATCH',
        body: { serverOrderId: order.id, productId: item.productId, voidedQuantity: qty, reason: reason.trim(), voidedBy: name ?? 'Admin', voidDate: posNow() },
      }),
    onSuccess: () => {
      onDone()
      onClose()
      toast(`Voided ${qty} × ${item.name}`)
    },
  })
  return (
    <Modal
      open
      title={`Void ${item.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Keep</Button>
          <Button variant="danger" loading={save.isPending} disabled={!reason.trim()} onClick={() => save.mutate()}>
            Void {qty}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Group label="Quantity to remove">
          <Stepper value={qty} min={1} max={max} onChange={setQty} />
        </Group>
        <Group label="Reason (shown in the void report)">
          <div className="mb-2 flex flex-wrap gap-2">
            {VOID_REASONS.map((r) => (
              <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>
            ))}
          </div>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Group>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- add items

interface CartLine {
  productId: number
  name: string
  price: number
  type: string
  qty: number
  note: string
}

function AddItemsModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const { name } = useAuth()
  const pricing = usePricing(order.branchId)
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const products = useQuery({
    queryKey: ['products', 'all-for-order'],
    queryFn: async () =>
      ((await api<Page<Record<string, unknown>[]>>('/products', { query: { page: 1, pageSize: 500 } })).data ?? [])
        .map(normalizeProduct)
        .filter((p) => p.isActive),
  })
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (products.data ?? []).filter((p) => !q || p.name.toLowerCase().includes(q) || p.productGroup.toLowerCase().includes(q)).slice(0, 60)
  }, [products.data, search])

  const add = (p: { id: number; name: string; price: number; type: string; productGroup: string }) =>
    setCart((c) => {
      const i = c.findIndex((l) => l.productId === p.id)
      if (i >= 0) return c.map((l, n) => (n === i ? { ...l, qty: l.qty + 1 } : l))
      return [...c, { productId: p.id, name: p.name, price: pricing.price(p), type: p.type, qty: 1, note: '' }]
    })
  const total = cart.reduce((s, l) => s + l.qty * l.price, 0)

  const save = useMutation({
    mutationFn: () =>
      api('/orders/update', {
        method: 'POST',
        body: {
          serverOrderId: order.id,
          employee: name ?? 'Admin',
          orderItems: cart.map((l) => ({
            productId: l.productId,
            quantity: l.qty,
            price: l.price,
            itemName: l.name,
            time: posNow(),
            employee: name ?? 'Admin',
            productType: l.type,
            modification: l.note.trim() || null,
          })),
        },
      }),
    onSuccess: () => {
      onDone()
      onClose()
      toast(`Added ${cart.reduce((s, l) => s + l.qty, 0)} items. The kitchen display shows them now.`)
    },
  })

  return (
    <Modal
      open
      wide
      title={`Add items to order #${order.id}`}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-sm text-slate-600">
            {cart.length > 0 && <>New items: <b className="text-slate-900">{formatMoney(total)}</b> (before VAT)</>}
          </span>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={cart.length === 0} onClick={() => save.mutate()}>
            Send to kitchen
          </Button>
        </>
      }
    >
      {save.error && <div className="mb-3"><ErrorBanner error={save.error} /></div>}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu" className="pl-9" />
          </div>
          {products.isLoading ? (
            <Spinner />
          ) : (
            <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
              {shown.map((p) => (
                <button
                  key={p.id}
                  onClick={() => add(p)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ring-1 ring-slate-200 hover:bg-brand-50 hover:ring-brand-200"
                >
                  <span>
                    <span className="font-medium text-slate-900">{p.name}</span>
                    <span className="ml-2 text-xs text-slate-500">{p.productGroup}</span>
                  </span>
                  <span className="font-medium text-brand-700 tabular-nums">{formatMoney(p.price)}</span>
                </button>
              ))}
              {shown.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No items found</p>}
            </div>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-700">New items</h3>
          {cart.length === 0 ? (
            <p className="rounded-lg bg-slate-50 py-10 text-center text-sm text-slate-500">Click items on the left to add them</p>
          ) : (
            <div className="space-y-2">
              {cart.map((l, n) => (
                <div key={l.productId} className="rounded-lg p-2 ring-1 ring-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900">{l.name}</span>
                    <div className="flex items-center gap-2">
                      <Stepper
                        value={l.qty}
                        min={0}
                        max={99}
                        onChange={(v) => setCart((c) => (v === 0 ? c.filter((_, i) => i !== n) : c.map((x, i) => (i === n ? { ...x, qty: v } : x))))}
                      />
                      <span className="w-20 text-right text-sm tabular-nums">{formatMoney(l.qty * l.price)}</span>
                    </div>
                  </div>
                  <Input
                    className="mt-2"
                    value={l.note}
                    placeholder="Kitchen note (optional)"
                    onChange={(e) => setCart((c) => c.map((x, i) => (i === n ? { ...x, note: e.target.value } : x)))}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- move table

interface TableStatus {
  id: number
  tableName: string
  capacity: number
  busy: boolean
  orderId: number | null
  amount: number | null
  guests: number | null
  joinedTo: string | null
}

/** Moves another busy table's order into this one; that table stays joined until the bill. */
function MergeModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [sourceId, setSourceId] = useState<number | null>(null)
  const tables = useQuery({
    queryKey: ['table-status', order.branchId],
    queryFn: () => api<TableStatus[]>(`/tables/status/${order.branchId}`),
  })
  // Each other open order once, by its main table
  const choices = (tables.data ?? []).filter((t) => t.busy && t.orderId && t.orderId !== order.id && !t.joinedTo)
  const source = choices.find((t) => t.orderId === sourceId)
  const save = useMutation({
    mutationFn: () => api(`/orders/${order.id}/merge`, { method: 'POST', body: { sourceOrderId: sourceId } }),
    onSuccess: () => {
      onDone()
      onClose()
      toast(`${source?.tableName} merged into ${order.tableNumber}. One bill for both.`)
    },
  })
  return (
    <Modal
      open
      title={`Merge a table into ${tablesLabel(order)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!sourceId} onClick={() => save.mutate()}>
            <Combine className="size-4" /> Merge{source ? ` ${source.tableName}` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="text-sm text-slate-600">
          The chosen table's items move into this order and it stays joined ({order.tableNumber} + …) until the bill.
          Then both tables are free.
        </p>
        {tables.isLoading ? (
          <Spinner />
        ) : choices.length === 0 ? (
          <p className="rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-600">No other table has an open order.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {choices.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSourceId(t.orderId)}
                aria-pressed={sourceId === t.orderId}
                className={`rounded-xl p-3 text-left ring-1 ${sourceId === t.orderId ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}
              >
                <div className="text-lg font-bold text-slate-900">{t.tableName}</div>
                <div className="text-xs text-slate-500">
                  #{t.orderId} · {formatMoney(t.amount ?? 0)}{t.guests ? ` · ${t.guests} guests` : ''}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

function MoveModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [table, setTable] = useState(order.tableNumber)
  const [guests, setGuests] = useState(Math.max(order.guest || 1, 1))
  const tables = useQuery({
    queryKey: ['table-status', order.branchId],
    queryFn: () => api<TableStatus[]>(`/tables/status/${order.branchId}`),
  })
  const save = useMutation({
    mutationFn: () => api('/orders/update-table-guest', { method: 'POST', body: { serverOrderId: order.id, tableNumber: table, guest: guests } }),
    onSuccess: () => {
      onDone()
      onClose()
      toast(table !== order.tableNumber ? `Moved to table ${table}` : 'Guests updated')
    },
  })
  const choices = (tables.data ?? []).filter((t) => !t.busy || t.tableName === order.tableNumber)
  return (
    <Modal
      open
      title="Move table / guests"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Group label="Table (free tables and the current one)">
          {tables.isLoading ? (
            <Spinner />
          ) : (
            <div className="flex flex-wrap gap-2">
              {choices.map((t) => (
                <Chip key={t.id} selected={t.tableName === table} onClick={() => setTable(t.tableName)}>
                  {t.tableName}
                  {t.tableName === order.tableNumber ? ' (now)' : ''}
                </Chip>
              ))}
            </div>
          )}
        </Group>
        <Group label="Guests">
          <Stepper value={guests} min={1} max={99} onChange={setGuests} />
        </Group>
        <CapacityWarning guests={guests} seats={seatsAt(tables.data ?? [], table)} table={table} />
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- bill

/** What is left to bill on an order, and its bills so far (split bill). */
interface Unbilled {
  orderId: number
  billed: boolean
  bills: { id: number; invoiceNumber: string | null; grandTotal: number; paymentMode: string; isVoid: boolean }[]
  items: { productId: number; itemName: string; type: string | null; price: number; quantity: number }[]
  remainingSubtotal: number
}
type BillLine = { key: string; name: string; productId: number; productType: string | null; price: number; quantity: number }

function BillModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  // Split bill: what is still unbilled, and the part bills made so far
  const unbilled = useQuery({
    queryKey: ['unbilled', order.id],
    queryFn: () => api<Unbilled>(`/orders/${order.id}/unbilled`),
  })
  const parts = (unbilled.data?.bills ?? []).filter((b) => !b.isVoid)
  const hasParts = order.partBilled || parts.length > 0
  const [split, setSplit] = useState(false)
  const [pick, setPick] = useState<Record<string, number>>({})
  const left: BillLine[] = (unbilled.data?.items ?? []).map((l) => ({
    key: `${l.productId}|${l.price}`,
    name: l.itemName,
    productId: l.productId,
    productType: l.type,
    price: l.price,
    quantity: l.quantity,
  }))
  const [payment, setPayment] = useState('Cash')
  const [discountPct, setDiscountPct] = useState(0)
  const [customerId, setCustomerId] = useState<number | null>(order.customerId)
  const [customerSearch, setCustomerSearch] = useState('')
  const customers = useQuery({
    queryKey: ['customers', 'all-for-bill'],
    queryFn: async () =>
      ((await api<Page<Record<string, unknown>[]>>('/customers/all', { query: { page: 1, pageSize: 500, sortParameter: 'name', sort: 'ascending' } })).data ?? [])
        .map(normalizeCustomer)
        .filter((c) => c.isActive),
  })
  const lines: BillLine[] = split
    ? left.map((l) => ({ ...l, quantity: Math.min(pick[l.key] ?? 0, l.quantity) })).filter((l) => l.quantity > 0)
    : hasParts
      ? left // the rest of a part-billed order
      : order.items
          .filter((i) => !i.isVoid && i.quantity > 0)
          .map((i) => ({ key: String(i.id), name: i.name, productId: i.productId, productType: i.productType ?? null, price: i.price, quantity: i.quantity }))
  const subtotal = lines.reduce((s, i) => s + i.quantity * i.price, 0)
  // Same arithmetic as the POS bill (IRD order): discount first, then VAT on the taxable amount.
  // Loyalty points are taken off after VAT, like a voucher.
  const discount = subtotal * (discountPct / 100)
  const taxable = Math.max(0, subtotal - discount)
  const vat = taxable * VAT_RATE
  // Loyalty points: the customer's balance from the server, used as an extra discount
  const loyaltySettings = useLoyaltySettings()
  const loyaltyOn = !!loyaltySettings.data?.enabled
  const balance = useQuery({
    queryKey: ['loyalty-balance', customerId],
    queryFn: () => api<LoyaltyBalance>(`/loyalty/customers/${customerId}/balance`),
    enabled: loyaltyOn && customerId != null,
  })
  const [usePoints, setUsePoints] = useState(0)
  const beforePoints = subtotal + vat - discount
  const maxPoints = balance.data ? maxRedeemable(balance.data.points, beforePoints, balance.data.settings) : 0
  const points = customerId != null && loyaltyOn ? Math.min(usePoints, maxPoints) : 0
  const pointsValue = balance.data ? Math.round(points * balance.data.settings.pointValue * 100) / 100 : 0
  const total = beforePoints - pointsValue
  // Mixed / partial payment: several parts adding up to the total; a Credit part is owed by the customer
  const [splitPay, setSplitPay] = useState(false)
  const [payParts, setPayParts] = useState<{ mode: string; amount: string }[]>([{ mode: 'Cash', amount: '' }, { mode: 'Mobile Payment', amount: '' }])
  const partsSum = payParts.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const unassigned = Math.round((total - partsSum) * 100) / 100
  const creditPart = payParts.filter((p) => p.mode === 'Credit').reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const partsOk = !splitPay || (Math.abs(unassigned) < 0.01 && payParts.every((p) => Number(p.amount) > 0))
  const setPart = (i: number, v: Partial<{ mode: string; amount: string }>) => setPayParts((ps) => ps.map((p, j) => (j === i ? { ...p, ...v } : p)))
  const needsCustomer = splitPay ? creditPart > 0 : payment === 'Credit' || payment === 'Complimentary'
  const customer = (customers.data ?? []).find((c) => c.id === customerId) ?? null
  const matches = (customers.data ?? [])
    .filter((c) => {
      const q = customerSearch.trim().toLowerCase()
      return q.length > 0 && (c.name.toLowerCase().includes(q) || c.phone.includes(q))
    })
    .slice(0, 6)

  const save = useMutation({
    mutationFn: () =>
      api<{ id?: number; invoiceNumber?: string; orderFullyBilled?: boolean | null }>('/bills', {
        method: 'POST',
        body: {
          branch: order.branchId,
          orderId: order.id,
          terminal: 'T1', // bills made in the admin panel use terminal T1
          billingDateTime: posNow(),
          customerId,
          paymentMode: splitPay ? payParts[0]?.mode ?? 'Cash' : payment,
          totalAmount: Number(subtotal.toFixed(2)),
          taxAmount: Number(vat.toFixed(2)),
          // Loyalty value is part of the discount, and sent on its own so the server can check it
          discount: Number((discount + pointsValue).toFixed(2)),
          redeemPoints: points,
          loyaltyDiscount: pointsValue,
          grandTotal: Number(total.toFixed(2)),
          printCount: 0,
          split: split || hasParts,
          payments: splitPay ? payParts.filter((p) => Number(p.amount) > 0).map((p) => ({ mode: p.mode, amount: Number(Number(p.amount).toFixed(2)) })) : null,
          billItemRequestList: lines.map((i) => ({
            itemName: i.name,
            quantity: i.quantity,
            price: i.price,
            productId: i.productId,
            type: i.productType,
          })),
        },
      }),
    onSuccess: (res) => {
      onDone()
      if (res?.orderFullyBilled === false) {
        // A part of a split bill: stay here for the next part
        toast(`Bill ${res.invoiceNumber ?? ''} saved · ${formatMoney(total)} ${payment}. Choose the items for the next bill.`)
        setPick({})
        setUsePoints(0)
        void unbilled.refetch()
        return
      }
      // Straight to the bill, where it can be printed
      if (res?.id) navigate(`/bills/${res.id}`)
      onClose()
      toast(`Bill ${res?.invoiceNumber ?? ''} saved · ${formatMoney(total)} ${splitPay ? 'split payment' : payment}${points ? ` · ${points} points used` : ''}`)
    },
  })

  return (
    <Modal
      open
      title={`Bill order #${order.id}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={(needsCustomer && !customerId) || lines.length === 0 || unbilled.isLoading || !partsOk} onClick={() => save.mutate()}>
            Charge {formatMoney(total)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        {unbilled.error && <ErrorBanner error={unbilled.error} onRetry={() => unbilled.refetch()} />}
        {parts.length > 0 && (
          <Group label="Bills so far">
            <div className="divide-y divide-slate-100 rounded-lg text-sm ring-1 ring-slate-200">
              {parts.map((b) => (
                <div key={b.id} className="flex items-center justify-between px-3 py-2">
                  <span>
                    <b className="text-slate-900">{b.invoiceNumber ?? `#${b.id}`}</b>
                    <span className="text-slate-500"> · {b.paymentMode}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">{formatMoney(b.grandTotal)}</span>
                    <Link to={`/bills/${b.id}`} target="_blank" className="font-medium text-brand-700 hover:underline">Print</Link>
                  </span>
                </div>
              ))}
            </div>
          </Group>
        )}
        <Group label="How to bill">
          <div className="flex flex-wrap gap-2">
            <Chip selected={!split} onClick={() => setSplit(false)}>{hasParts ? 'Everything left' : 'One bill'}</Chip>
            <Chip selected={split} onClick={() => setSplit(true)}>Split by item</Chip>
          </div>
        </Group>
        {split && (
          <Group label="Items on this bill">
            {unbilled.isLoading ? (
              <Spinner />
            ) : (
              <div className="rounded-lg ring-1 ring-slate-200">
                <div className="divide-y divide-slate-100">
                  {left.map((l) => {
                    const q = Math.min(pick[l.key] ?? 0, l.quantity)
                    return (
                      <div key={l.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900">{l.name}</div>
                          <div className="text-xs text-slate-500">{formatMoney(l.price)} · {l.quantity} left</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Stepper value={q} min={0} max={l.quantity} onChange={(v) => setPick((p) => ({ ...p, [l.key]: v }))} />
                          <Button variant="ghost" className="px-2 text-xs" onClick={() => setPick((p) => ({ ...p, [l.key]: q === l.quantity ? 0 : l.quantity }))}>
                            {q === l.quantity ? 'None' : 'All'}
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="flex justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
                  <span>Pick the items this guest pays for. The order stays open until everything is billed.</span>
                  <button className="font-medium text-brand-700 hover:underline" onClick={() => setPick(Object.fromEntries(left.map((l) => [l.key, l.quantity])))}>
                    Select all
                  </button>
                </div>
              </div>
            )}
          </Group>
        )}
        <Group label="Payment">
          <div className="flex flex-wrap gap-2">
            {PAYMENT_MODES.map((m) => (
              <Chip key={m} selected={!splitPay && payment === m} onClick={() => { setSplitPay(false); setPayment(m) }}>{m}</Chip>
            ))}
            <Chip selected={splitPay} onClick={() => setSplitPay(true)}>Split payment</Chip>
          </div>
          {splitPay && (
            <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
              {payParts.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Select value={p.mode} onChange={(e) => setPart(i, { mode: e.target.value })} aria-label={`Payment ${i + 1} method`} className="flex-1">
                    {PAYMENT_MODES.filter((m) => m !== 'Complimentary').map((m) => (
                      <option key={m} value={m}>{m === 'Credit' ? 'Pay later (customer credit)' : m}</option>
                    ))}
                  </Select>
                  <Input type="number" min={0} step="0.01" value={p.amount} placeholder="0" onChange={(e) => setPart(i, { amount: e.target.value })}
                    className="w-32 text-right" aria-label={`Payment ${i + 1} amount`} />
                  <Button variant="ghost" className="px-2" aria-label="Fill the rest" title="Fill the rest" disabled={unassigned <= 0}
                    onClick={() => setPart(i, { amount: String(Math.round(((Number(p.amount) || 0) + unassigned) * 100) / 100) })}>Rest</Button>
                  {payParts.length > 1 && (
                    <Button variant="ghost" className="px-2" aria-label="Remove payment" onClick={() => setPayParts((ps) => ps.filter((_, j) => j !== i))}><X className="size-4" /></Button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button className="font-medium text-brand-700 hover:underline" onClick={() => setPayParts((ps) => [...ps, { mode: 'Credit Card', amount: '' }])}>+ Another method</button>
                {Math.abs(unassigned) < 0.01 ? (
                  <span className="text-emerald-700">Adds up to {formatMoney(total)}</span>
                ) : unassigned > 0 ? (
                  <span className="flex items-center gap-2 text-amber-700">
                    {formatMoney(unassigned)} not assigned
                    <button className="font-medium text-brand-700 underline" onClick={() => setPayParts((ps) => [...ps, { mode: 'Credit', amount: String(unassigned) }])}>
                      Rest on credit
                    </button>
                  </span>
                ) : (
                  <span className="text-red-700">{formatMoney(-unassigned)} too much</span>
                )}
              </div>
              {creditPart > 0 && (
                <p className="text-xs text-slate-600">{formatMoney(creditPart)} is owed by the customer and shows on their credit account until paid.</p>
              )}
            </div>
          )}
        </Group>
        <Group label="Discount">
          <div className="flex flex-wrap gap-2">
            {DISCOUNTS.map((d) => (
              <Chip key={d} selected={discountPct === d} onClick={() => setDiscountPct(d)}>{d === 0 ? 'None' : `${d}%`}</Chip>
            ))}
          </div>
        </Group>
        <Group label={needsCustomer ? 'Customer (required for this payment)' : 'Customer (optional)'}>
          {customer ? (
            <div className="flex items-center justify-between rounded-lg px-3 py-2 ring-1 ring-slate-200">
              <span className="text-sm">
                <b className="text-slate-900">{customer.name}</b> <span className="text-slate-500">{customer.phone}</span>
              </span>
              <Button variant="ghost" className="px-2" aria-label="Remove customer" onClick={() => { setCustomerId(null); setUsePoints(0) }}>
                <X className="size-4" />
              </Button>
            </div>
          ) : (
            <>
              <Input value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} placeholder="Search by name or phone" />
              {matches.length > 0 && (
                <div className="mt-1 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                  {matches.map((c) => (
                    <button key={c.id} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                      onClick={() => { setCustomerId(c.id); setCustomerSearch('') }}>
                      {c.name} <span className="text-slate-500">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </Group>
        {loyaltyOn && customer && (
          <Group label="Loyalty points">
            {balance.isLoading ? (
              <Spinner />
            ) : balance.error ? (
              <ErrorBanner error={balance.error} onRetry={() => balance.refetch()} />
            ) : balance.data ? (
              <div className="rounded-lg p-3 ring-1 ring-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <b className="text-slate-900">{balance.data.points.toLocaleString()} points</b>
                    <span className="text-slate-500"> · worth {formatMoney(balance.data.value)}</span>
                  </span>
                  {maxPoints > 0 ? (
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={maxPoints}
                        step={1}
                        value={points || ''}
                        placeholder="0"
                        onChange={(e) => setUsePoints(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                        className="w-24 text-right"
                        aria-label="Points to use"
                      />
                      <Button variant="secondary" className="whitespace-nowrap" onClick={() => setUsePoints(points === maxPoints ? 0 : maxPoints)}>
                        {points === maxPoints ? 'Don’t use' : `Use ${maxPoints}`}
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {balance.data.points < balance.data.settings.minRedeemPoints
                        ? `Needs ${balance.data.settings.minRedeemPoints} points to use`
                        : 'No points to use on this bill'}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  This bill earns about {Math.floor(Math.max(0, total) / balance.data.settings.spendPerPoint)} points
                  {payment === 'Complimentary' ? ' (none for complimentary)' : ''}.
                </p>
              </div>
            ) : null}
          </Group>
        )}
        <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
          <Row label="Subtotal" value={formatMoney(subtotal)} />
          {discount > 0 && <Row label={`Discount ${discountPct}%`} value={`- ${formatMoney(discount)}`} />}
          {discount > 0 && <Row label="Taxable amount" value={formatMoney(taxable)} />}
          <Row label="VAT 13%" value={formatMoney(vat)} />
          {pointsValue > 0 && <Row label={`Loyalty ${points} points`} value={`- ${formatMoney(pointsValue)}`} />}
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-semibold text-slate-900">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(total)}</span>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Bills made here are numbered as terminal T1 (kept for the admin panel). After charging, the bill opens so you can print it.
        </p>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- small parts

/** Titled group of controls. Not a <label>: a label around buttons makes its title text press the first button. */
function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1.5 text-sm font-medium text-slate-700">{label}</div>
      {children}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}


