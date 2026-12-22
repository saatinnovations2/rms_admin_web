import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, HandCoins, Plus } from 'lucide-react'
import { api } from '../../lib/api'
import { PAY_MODES, type SupplierEntry, type SupplierLedger } from '../../lib/inventory'
import { formatMoney } from '../../lib/format'
import { Badge, Button, Card, Chip, EmptyState, ErrorBanner, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../../components/ui'
import { useToast } from '../../components/toast'

/** One supplier: every bill and payment, with what is owed after each. */
export default function SupplierAccount() {
  const id = Number(useParams().id)
  const qc = useQueryClient()
  const toast = useToast()
  const ledger = useQuery({ queryKey: ['inv-ledger', id], queryFn: () => api<SupplierLedger>(`/inventory/suppliers/${id}/ledger`) })
  const [paying, setPaying] = useState(false)
  const [voiding, setVoiding] = useState<SupplierEntry | null>(null)
  const done = (d: SupplierLedger, msg: string) => {
    qc.setQueryData(['inv-ledger', id], d)
    qc.invalidateQueries({ queryKey: ['inv-suppliers'] })
    toast(msg)
  }
  if (ledger.isLoading) return <Spinner />
  if (ledger.error || !ledger.data) return <ErrorBanner error={ledger.error} onRetry={() => ledger.refetch()} />
  const { supplier: s, totalPurchased, totalPaid, entries } = ledger.data
  return (
    <>
      <Link to="/inventory/suppliers" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Suppliers
      </Link>
      <PageHeader title={s.name} description={[s.phone, s.panNumber && `PAN ${s.panNumber}`, s.address].filter(Boolean).join(' · ')}
        actions={
          <>
            <Link to="/inventory/purchases/new" className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
              <Plus className="size-4" /> New purchase
            </Link>
            <Button onClick={() => setPaying(true)} disabled={!(s.owed > 0.004)}><HandCoins className="size-4" /> Pay supplier</Button>
          </>
        } />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Tile label="Bought" value={formatMoney(totalPurchased)} />
        <Tile label="Paid" value={formatMoney(totalPaid)} />
        <Tile label={s.owed < -0.004 ? 'Paid in advance' : 'You owe'} value={formatMoney(Math.abs(s.owed))} tone={s.owed > 0.004 ? 'red' : 'green'} />
      </div>
      <Card>
        <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">History</div>
        {entries.length === 0 ? <EmptyState title="No purchases yet" /> : (
          <Table head={<><Th>Date</Th><Th>Entry</Th><Th>Details</Th><Th className="text-right">Bill</Th><Th className="text-right">Paid</Th><Th className="text-right">You owe</Th><Th /></>}>
            {entries.map((e) => (
              <tr key={`${e.type}-${e.id}`} className={e.voided ? 'bg-slate-50 text-slate-400' : 'hover:bg-slate-50/60'}>
                <Td className="whitespace-nowrap">{e.date.slice(0, 10)}</Td>
                <Td>
                  {e.type === 'PURCHASE'
                    ? <Link to={`/inventory/purchases/${e.id}`} className={`font-medium hover:underline ${e.voided ? 'line-through' : 'text-brand-700'}`}>{e.reference}</Link>
                    : <span className={`font-medium ${e.voided ? 'line-through' : 'text-slate-900'}`}>{e.reference}</span>}
                  {e.voided && <> <Badge tone="red">Voided</Badge></>}
                </Td>
                <Td className="text-sm">
                  {[e.type === 'PURCHASE' && e.paidNow > 0 ? `paid ${formatMoney(e.paidNow)} then${e.paymentMode ? ` (${e.paymentMode})` : ''}` : e.paymentMode, e.note, e.by && `by ${e.by}`].filter(Boolean).join(' · ')}
                  {e.voided && e.voidReason && <div className="text-xs">Void reason: {e.voidReason}</div>}
                </Td>
                <Td className="text-right tabular-nums">{e.type === 'PURCHASE' ? formatMoney(e.amount) : ''}</Td>
                <Td className="text-right tabular-nums text-emerald-700">{e.type === 'PAYMENT' ? formatMoney(e.amount) : e.paidNow > 0 ? formatMoney(e.paidNow) : ''}</Td>
                <Td className="text-right font-medium text-slate-900 tabular-nums">{e.balanceAfter == null ? '' : formatMoney(e.balanceAfter)}</Td>
                <Td className="text-right">
                  {e.type === 'PAYMENT' && !e.voided && (
                    <Button variant="ghost" className="px-2" title="Void payment" aria-label={`Void ${e.reference}`} onClick={() => setVoiding(e)}><Ban className="size-4 text-red-600" /></Button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {paying && <PayModal supplierId={id} name={s.name} owed={s.owed} onClose={() => setPaying(false)}
        onDone={(d, amt) => { setPaying(false); done(d, `Paid ${formatMoney(amt)} to ${s.name}`) }} />}
      {voiding && <VoidModal entry={voiding} onClose={() => setVoiding(null)} onDone={(d) => { setVoiding(null); done(d, `${voiding.reference} voided`) }} />}
    </>
  )
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'red' | 'green' }) {
  return (
    <Card className="p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone === 'red' ? 'text-red-700' : tone === 'green' ? 'text-emerald-700' : 'text-slate-900'}`}>{value}</div>
    </Card>
  )
}

function PayModal({ supplierId, name, owed, onClose, onDone }: { supplierId: number; name: string; owed: number; onClose: () => void; onDone: (d: SupplierLedger, amt: number) => void }) {
  const [amount, setAmount] = useState(owed.toFixed(2))
  const [mode, setMode] = useState('Cash')
  const [note, setNote] = useState('')
  const v = Number(amount)
  const bad = !(v > 0) ? 'Enter the amount paid' : v > owed + 0.004 ? `You owe ${name} only ${formatMoney(owed)}` : null
  const save = useMutation({
    mutationFn: () => api<SupplierLedger>(`/inventory/suppliers/${supplierId}/payments`, { method: 'POST', body: { amount: Math.round(v * 100) / 100, paymentMode: mode, note: note.trim() || null } }),
    onSuccess: (d) => onDone(d, v),
  })
  return (
    <Modal open title={`Pay ${name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!!bad} loading={save.isPending} onClick={() => save.mutate()}>Record payment</Button></>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="rounded-lg bg-brand-50 px-3 py-2 text-sm">You owe <b>{formatMoney(owed)}</b></div>
        <div>
          <label htmlFor="sp-amount" className="mb-1.5 block text-sm font-medium text-slate-700">Amount paid (Rs.)</label>
          <Input id="sp-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          {bad && amount !== '' && <p className="mt-1 text-sm text-red-600">{bad}</p>}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Paid by">
          {PAY_MODES.map((m) => <Chip key={m} selected={mode === m} onClick={() => setMode(m)}>{m}</Chip>)}
        </div>
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note, e.g. cheque no." aria-label="Note" />
      </div>
    </Modal>
  )
}

function VoidModal({ entry, onClose, onDone }: { entry: SupplierEntry; onClose: () => void; onDone: (d: SupplierLedger) => void }) {
  const [reason, setReason] = useState('')
  const save = useMutation({
    mutationFn: () => api<SupplierLedger>(`/inventory/supplier-payments/${entry.id}/void`, { method: 'POST', body: { reason: reason.trim() } }),
    onSuccess: onDone,
  })
  return (
    <Modal open title={`Void ${entry.reference}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Keep it</Button><Button variant="danger" disabled={!reason.trim()} loading={save.isPending} onClick={() => save.mutate()}>Void payment</Button></>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="text-sm text-slate-600">{formatMoney(entry.amount)} goes back onto what you owe. The payment stays in the history, marked voided.</p>
        <div className="flex flex-wrap gap-2">
          {['Entered twice', 'Wrong amount', 'Wrong supplier', 'Cheque bounced'].map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>)}
        </div>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" aria-label="Reason" />
      </div>
    </Modal>
  )
}
