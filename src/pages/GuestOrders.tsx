import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, QrCode as QrIcon, X } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, Chip, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner } from '../components/ui'
import { useToast } from '../components/toast'

export interface GuestLine { productId: number; name: string; type: string; quantity: number; price: number; note: string | null }
export interface GuestOrder {
  id: number; branchId: number; table: string; items: GuestLine[]; total: number; guestName: string | null; note: string | null
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED'; createdAt: string; handledBy: string | null; handledAt: string | null
  handledTerminal: string | null; orderId: number | null; rejectReason: string | null
}

export function useGuestOrders() {
  return useQuery({ queryKey: ['guest-orders'], queryFn: () => api<GuestOrder[]>('/guest-orders'), refetchInterval: 30_000 })
}

/** Shown on every admin page while guests are waiting for an answer. */
export function GuestOrdersBanner() {
  const q = useGuestOrders()
  const waiting = (q.data ?? []).filter((g) => g.status === 'PENDING')
  if (waiting.length === 0) return null
  return (
    <Link to="/guest-orders" className="mb-6 flex print:hidden items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
      <QrIcon className="size-5" />
      <span className="flex-1 font-medium">
        {waiting.length} table order{waiting.length === 1 ? '' : 's'} from the QR menu waiting · {[...new Set(waiting.map((g) => g.table))].join(', ')}
      </span>
      <span className="text-sm font-semibold underline">Review</span>
    </Link>
  )
}

const REASONS = ['That item is finished, sorry', 'The kitchen is closing', 'Please order with a waiter']

/** Orders guests sent from the table QR menu: accept (they go to the kitchen) or reject. */
export default function GuestOrders() {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useGuestOrders()
  const [rejecting, setRejecting] = useState<GuestOrder | null>(null)
  const accept = useMutation({
    mutationFn: (g: GuestOrder) => api<GuestOrder>(`/guest-orders/${g.id}/accept`, { method: 'POST', body: {} }),
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ['guest-orders'] }); qc.invalidateQueries({ queryKey: ['orders'] })
      toast(`Table ${g.table}: sent to the kitchen`)
    },
    onError: () => qc.invalidateQueries({ queryKey: ['guest-orders'] }),
  })
  const rows = q.data ?? []
  const waiting = rows.filter((g) => g.status === 'PENDING')
  const done = rows.filter((g) => g.status !== 'PENDING')
  return (
    <>
      <PageHeader title="Table orders" description="Orders guests sent from the QR code on their table. Accepting adds them to the table's order and sends them to the kitchen."
        actions={<Link to="/tables/qr" className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"><QrIcon className="size-4" /> QR codes</Link>} />
      {accept.error && <div className="mb-4"><ErrorBanner error={accept.error} /></div>}
      {q.isLoading ? <Spinner /> : q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          {waiting.length === 0 ? (
            <Card><EmptyState title="Nothing waiting">New table orders appear here and on every POS device.</EmptyState></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {waiting.map((g) => (
                <Card key={g.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xl font-bold text-slate-900">Table {g.table}</div>
                      <div className="text-sm text-slate-500">{formatUtcDateTime(g.createdAt)}{g.guestName && ` · ${g.guestName}`}</div>
                    </div>
                    <Badge tone="amber">Waiting</Badge>
                  </div>
                  <div className="mt-3 divide-y divide-slate-100 text-sm">
                    {g.items.map((i, n) => (
                      <div key={n} className="flex justify-between gap-3 py-1.5">
                        <span><b>{i.quantity}×</b> {i.name}{i.note && <span className="block text-xs text-amber-700">{i.note}</span>}</span>
                        <span className="tabular-nums text-slate-600">{formatMoney(i.price * i.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  {g.note && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">“{g.note}”</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-semibold tabular-nums">{formatMoney(g.total)}</span>
                    <div className="flex gap-2">
                      <Button variant="secondary" onClick={() => setRejecting(g)}><X className="size-4" /> Reject</Button>
                      <Button loading={accept.isPending && accept.variables?.id === g.id} onClick={() => accept.mutate(g)}><Check className="size-4" /> Accept</Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
          {done.length > 0 && (
            <Card className="mt-6">
              <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Answered in the last 3 hours</div>
              <div className="divide-y divide-slate-100">
                {done.map((g) => (
                  <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span><b>Table {g.table}</b> · {g.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span>
                    <span className="text-slate-500">
                      {g.status === 'ACCEPTED' ? <Badge tone="green">Accepted</Badge> : <Badge tone="red">Rejected</Badge>}{' '}
                      {g.handledBy}{g.handledTerminal && ` (${g.handledTerminal})`}
                      {g.orderId && <> · <Link to={`/orders/${g.orderId}`} className="text-brand-700 hover:underline">order #{g.orderId}</Link></>}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
      {rejecting && <RejectModal order={rejecting} onClose={() => setRejecting(null)} onDone={() => { qc.invalidateQueries({ queryKey: ['guest-orders'] }); setRejecting(null); toast('The guest sees your reason') }} />}
    </>
  )
}

function RejectModal({ order, onClose, onDone }: { order: GuestOrder; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const save = useMutation({
    mutationFn: () => api(`/guest-orders/${order.id}/reject`, { method: 'POST', body: { reason } }),
    onSuccess: onDone,
  })
  return (
    <Modal open title={`Reject table ${order.table}'s order?`} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="danger" loading={save.isPending} disabled={!reason.trim()} onClick={() => save.mutate()}>Reject</Button>
    </>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="flex flex-wrap gap-2">{REASONS.map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>)}</div>
        <Field label="Message for the guest"><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></Field>
      </div>
    </Modal>
  )
}
