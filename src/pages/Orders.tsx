import { Fragment, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react'
import { api } from '../lib/api'
import { useLiveConnected } from '../lib/live'
import { normalizeOrder, tablesLabel, type Order, type OrderItem, type Page } from '../lib/types'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Card, EmptyState, ErrorBanner, Input, PageHeader, Pagination, Select, Spinner, Table, Td, Th } from '../components/ui'
import { DateRangePicker, useDateRange, ymd } from '../components/DateRange'
import { useBranchScope } from '../lib/branchScope'
import { useBranches } from './Branches'

const PAGE_SIZE = 25
export const ORDER_TYPE_LABEL: Record<string, string> = { DINEIN: 'Dine-in', TAKEAWAY: 'Takeaway', DELIVERY: 'Delivery' }

export function OrderStatusBadge({
  status,
  billed,
  cancelled,
  mergedInto,
}: {
  status: string
  billed: boolean
  cancelled?: boolean
  mergedInto?: number | null
}) {
  if (mergedInto) return <Badge tone="slate">Merged into #{mergedInto}</Badge>
  if (cancelled || status === 'VOIDED') return <Badge tone="red">Cancelled</Badge>
  if (billed) return <Badge tone="green">Billed</Badge>
  if (status === 'COMPLETED') return <Badge tone="green">Completed</Badge>
  return <Badge tone="amber">Open</Badge>
}

/** Where an item is in the kitchen. */
export function KitchenBadge({ item }: { item: OrderItem }) {
  if (item.isVoid) return <Badge tone="red">Voided</Badge>
  const s = item.kitchenStatus
  if (s === 'Billed') return <Badge tone="slate">Closed at bill</Badge>
  if (s === 'Cancelled') return <Badge tone="red">Cancelled</Badge>
  if (item.done || s === 'Completed') return <Badge tone="green">Done</Badge>
  if (item.seen || s === 'In Progress') return <Badge tone="blue">Preparing</Badge>
  return <Badge tone="amber">New</Badge>
}

const STATES = [
  { id: '', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'billed', label: 'Billed' },
  { id: 'cancelled', label: 'Cancelled' },
]

export default function Orders() {
  const live = useLiveConnected()
  const [page, setPage] = useState(1)
  const [state, setState] = useState('')
  const [type, setType] = useState('')
  const [branchId, setBranchId] = useBranchScope() // '' = all branches; shared with the bar at the top
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [showAll, setShowAll] = useState(false)
  const navigate = useNavigate()
  const { start, end, valid, pickerProps } = useDateRange('today')
  const branches = useBranches()
  const from = ymd(start)
  const to = ymd(end)

  // Search after typing stops; any filter change goes back to page 1
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])
  useEffect(() => setPage(1), [state, type, branchId, q, from, to])

  const list = useQuery({
    queryKey: ['orders', page, state, type, branchId, q, from, to],
    enabled: valid,
    // Live updates come over the websocket (SalesLive); only while it is down, check once a minute
    refetchInterval: live ? false : 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await api<Page<Record<string, unknown>[]>>('/orders', {
        query: { page, pageSize: PAGE_SIZE, state, type, branchId, q, from, to },
      })
      return { ...res, data: (res.data ?? []).map(normalizeOrder) }
    },
  })
  const orders = list.data?.data ?? []

  return (
    <>
      <PageHeader
        title="Orders"
        description="Every order taken on the POS, including ones not billed yet. Open one to change it."
        actions={
          <Link to="/orders/new" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-800">
            <Plus className="size-4" /> New order
          </Link>
        }
      />
      <DateRangePicker {...pickerProps} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200" role="group" aria-label="Status">
          {STATES.map((st) => (
            <button
              key={st.id}
              onClick={() => setState(st.id)}
              aria-pressed={state === st.id}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${state === st.id ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {st.label}
            </button>
          ))}
        </div>
        <div className="w-40">
          <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Order type">
            <option value="">All types</option>
            <option value="DINEIN">Dine-in</option>
            <option value="TAKEAWAY">Takeaway</option>
            <option value="DELIVERY">Delivery</option>
          </Select>
        </div>
        {(branches.data ?? []).length > 1 && (
          <div className="w-44">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {(branches.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="relative w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Table, customer, waiter, terminal or #"
            className="pl-9"
            aria-label="Search orders"
          />
        </div>
        {list.data && <span className="text-sm text-slate-500">{list.data.totalData} orders</span>}
        <button
          type="button"
          onClick={() => { setShowAll(!showAll); setOpen(new Set()) }}
          aria-pressed={showAll}
          className="ml-auto rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-white"
        >
          {showAll ? 'Hide items' : 'Show items of every order'}
        </button>
      </div>
      <Card>
        {list.isLoading ? (
          <Spinner />
        ) : list.error ? (
          <div className="p-4">
            <ErrorBanner error={list.error} onRetry={() => list.refetch()} />
          </div>
        ) : orders.length === 0 ? (
          <EmptyState title="No orders match these filters" />
        ) : (
          <>
            <Table
              head={
                <>
                  <Th className="w-8" />
                  <Th>Order</Th>
                  <Th>Placed</Th>
                  <Th>Type</Th>
                  <Th>Table</Th>
                  <Th>Customer</Th>
                  <Th className="text-right">Items</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Status</Th>
                </>
              }
            >
              {orders.map((o) => {
                const expanded = showAll !== open.has(o.id)
                const toggle = () => setOpen((prev) => {
                  const next = new Set(prev)
                  if (next.has(o.id)) next.delete(o.id)
                  else next.add(o.id)
                  return next
                })
                return (
                  <Fragment key={o.id}>
                    <tr className={`cursor-pointer hover:bg-slate-50/60 ${expanded ? 'bg-slate-50/60' : ''}`} onClick={() => navigate(`/orders/${o.id}`)}>
                      <Td className="pr-0">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); toggle() }}
                          aria-expanded={expanded}
                          aria-label={`${expanded ? 'Hide' : 'Show'} items of order ${o.id}`}
                          title={expanded ? 'Hide items' : 'Show items here'}
                          className="rounded p-1 text-slate-500 hover:bg-slate-200"
                        >
                          {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </button>
                      </Td>
                      <Td>
                        <Link to={`/orders/${o.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand-700 hover:underline">
                          #{o.id}
                        </Link>
                      </Td>
                      <Td>{formatUtcDateTime(o.orderPlacedTime)}</Td>
                      <Td>{ORDER_TYPE_LABEL[o.orderType] ?? o.orderType}</Td>
                      <Td>{tablesLabel(o) || '—'}</Td>
                      <Td>{o.customerName || '—'}</Td>
                      <Td className="text-right tabular-nums">{o.items.filter((i) => !i.isVoid).reduce((s, i) => s + i.quantity, 0)}</Td>
                      <Td className="text-right font-medium text-slate-900 tabular-nums">{formatMoney(o.total)}</Td>
                      <Td>
                        <OrderStatusBadge status={o.status} billed={o.isBilled} cancelled={o.isCancelled} mergedInto={o.mergedInto} />
                      </Td>
                    </tr>
                    {expanded && (
                      <tr className="bg-slate-50/60">
                        <td colSpan={9} className="px-4 pt-0 pb-4">
                          <OrderItemsPreview order={o} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </Table>
            <Pagination page={page} totalPages={list.data?.totalPage ?? 1} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  )
}

/** The items of one order, shown under its row in the list. */
function OrderItemsPreview({ order }: { order: Order }) {
  if (order.items.length === 0) return <p className="py-2 pl-10 text-sm text-slate-500">No items.</p>
  return (
    <div className="ml-10 overflow-hidden rounded-lg bg-white ring-1 ring-slate-200">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs font-medium tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-3 py-2">Item</th>
            <th className="px-3 py-2 text-right">Qty</th>
            <th className="px-3 py-2 text-right">Price</th>
            <th className="px-3 py-2 text-right">Amount</th>
            <th className="px-3 py-2">Kitchen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {order.items.map((i) => (
            <tr key={i.id} className={i.isVoid ? 'text-slate-400' : ''}>
              <td className="px-3 py-2">
                <span className={i.isVoid ? 'line-through' : 'font-medium text-slate-900'}>{i.name}</span>
                {i.modification && <div className="text-xs text-slate-500">{i.modification}</div>}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{i.quantity}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatMoney(i.price)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatMoney(i.price * i.quantity)}</td>
              <td className="px-3 py-2">
                <KitchenBadge item={i} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
