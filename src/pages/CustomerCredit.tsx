import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, HandCoins } from 'lucide-react'
import { api } from '../lib/api'
import type { CreditLedger, LedgerEntry } from '../lib/types'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, Chip, EmptyState, ErrorBanner, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'

const PAY_MODES = ['Cash', 'Mobile Payment', 'Bank Transfer', 'Credit Card', 'Cheque']

function useCreditLedger(customerId: number) {
  return useQuery({
    queryKey: ['credit', customerId],
    queryFn: () => api<CreditLedger>(`/credit/customers/${customerId}`),
  })
}

/** A customer's credit account: every credit bill and every payment back, with the running balance. */
export default function CustomerCredit() {
  const id = Number(useParams().id)
  const qc = useQueryClient()
  const toast = useToast()
  const ledger = useCreditLedger(id)
  const [paying, setPaying] = useState(false)
  const [voiding, setVoiding] = useState<LedgerEntry | null>(null)
  const done = (data: CreditLedger, msg: string) => {
    qc.setQueryData(['credit', id], data)
    qc.invalidateQueries({ queryKey: ['credit-summaries'] })
    toast(msg)
  }

  if (ledger.isLoading) return <Spinner />
  if (ledger.error || !ledger.data) return <ErrorBanner error={ledger.error} onRetry={() => ledger.refetch()} />
  const s = ledger.data.summary
  const owes = s.balance > 0.004

  return (
    <>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <PageHeader
        title={`${s.name} · credit`}
        description={[s.phone, `${s.creditBills} credit bill${s.creditBills === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
        actions={
          <Button onClick={() => setPaying(true)} disabled={!owes}>
            <HandCoins className="size-4" /> Record payment
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Tile label="Billed on credit" value={formatMoney(s.totalCredit)} />
        <Tile label="Paid back" value={formatMoney(s.totalPaid)} />
        <Tile label="Owes now" value={formatMoney(s.balance)} tone={owes ? 'red' : 'green'}
          sub={owes ? (s.lastPaymentAt ? `Last paid ${formatUtcDateTime(s.lastPaymentAt)}` : 'Nothing paid back yet') : 'All settled'} />
      </div>
      <Card>
        <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">History</div>
        {ledger.data.entries.length === 0 ? (
          <EmptyState title="No credit bills yet">Bills paid with “Credit” for this customer show up here.</EmptyState>
        ) : (
          <Table
            head={
              <>
                <Th>Date</Th>
                <Th>Entry</Th>
                <Th>Details</Th>
                <Th className="text-right">Billed</Th>
                <Th className="text-right">Paid</Th>
                <Th className="text-right">Balance</Th>
                <Th className="text-right" />
              </>
            }
          >
            {ledger.data.entries.map((e) => (
              <tr key={`${e.type}-${e.id}`} className={e.voided ? 'bg-slate-50 text-slate-400' : 'hover:bg-slate-50/60'}>
                <Td className="whitespace-nowrap">{formatUtcDateTime(e.date)}</Td>
                <Td>
                  {e.type === 'BILL' ? (
                    <Link to={`/bills/${e.billId}`} className="font-medium text-brand-700 hover:underline">
                      Bill {e.reference}
                    </Link>
                  ) : (
                    <span className={`font-medium ${e.voided ? 'line-through' : 'text-slate-900'}`}>{e.reference}</span>
                  )}
                  {e.voided && <Badge tone="red">Voided</Badge>}
                </Td>
                <Td className="text-sm">
                  {e.type === 'BILL'
                    ? [e.note, e.by && `Terminal ${e.by}`].filter(Boolean).join(' · ')
                    : [e.paymentMode, e.note, e.by && `by ${e.by}`].filter(Boolean).join(' · ')}
                  {e.voided && e.voidReason && <div className="text-xs">Void reason: {e.voidReason}</div>}
                </Td>
                <Td className="text-right tabular-nums">{e.type === 'BILL' ? formatMoney(e.amount) : ''}</Td>
                <Td className={`text-right tabular-nums ${e.voided ? 'line-through' : 'text-emerald-700'}`}>
                  {e.type === 'PAYMENT' ? formatMoney(e.amount) : ''}
                </Td>
                <Td className="text-right font-medium text-slate-900 tabular-nums">{e.balanceAfter == null ? '' : formatMoney(e.balanceAfter)}</Td>
                <Td className="text-right">
                  {e.type === 'PAYMENT' && !e.voided && (
                    <Button variant="ghost" title="Void payment" aria-label={`Void ${e.reference}`} onClick={() => setVoiding(e)}>
                      <Ban className="size-4 text-red-600" />
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {paying && (
        <PaymentModal
          customerId={id}
          name={s.name}
          owed={s.balance}
          onClose={() => setPaying(false)}
          onDone={(data, amount) => {
            setPaying(false)
            done(data, `Recorded ${formatMoney(amount)} from ${s.name}`)
          }}
        />
      )}
      {voiding && (
        <VoidPaymentModal
          entry={voiding}
          onClose={() => setVoiding(null)}
          onDone={(data) => {
            setVoiding(null)
            done(data, `${voiding.reference} voided`)
          }}
        />
      )}
    </>
  )
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'red' | 'green' }) {
  const color = tone === 'red' ? 'text-red-700' : tone === 'green' ? 'text-emerald-700' : 'text-slate-900'
  return (
    <Card className="p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Card>
  )
}

function PaymentModal({ customerId, name, owed, onClose, onDone }: {
  customerId: number; name: string; owed: number; onClose: () => void; onDone: (d: CreditLedger, amount: number) => void
}) {
  const [amount, setAmount] = useState(owed.toFixed(2))
  const [mode, setMode] = useState('Cash')
  const [note, setNote] = useState('')
  const value = Number(amount)
  const bad = !(value > 0) ? 'Enter the amount received' : value > owed + 0.004 ? `${name} owes only ${formatMoney(owed)}` : null
  const save = useMutation({
    mutationFn: () => api<CreditLedger>(`/credit/customers/${customerId}/payments`, {
      method: 'POST', body: { amount: Math.round(value * 100) / 100, paymentMode: mode, note: note.trim() || null },
    }),
    onSuccess: (d) => onDone(d, value),
  })
  return (
    <Modal
      open
      title={`Payment from ${name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!!bad} onClick={() => save.mutate()}>Record {value > 0 ? formatMoney(value) : 'payment'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-slate-700">Owes <b className="text-slate-900">{formatMoney(owed)}</b></div>
        <div>
          <label htmlFor="pay-amount" className="mb-1.5 block text-sm font-medium text-slate-700">Amount received (Rs.)</label>
          <Input id="pay-amount" type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          <div className="mt-2 flex flex-wrap gap-2">
            <Chip selected={Math.abs(value - owed) < 0.005} onClick={() => setAmount(owed.toFixed(2))}>Full amount</Chip>
            <Chip selected={Math.abs(value - owed / 2) < 0.005} onClick={() => setAmount((Math.round(owed * 50) / 100).toFixed(2))}>Half</Chip>
          </div>
          {bad && amount !== '' && <p className="mt-1 text-sm text-red-600">{bad}</p>}
        </div>
        <div role="group" aria-label="Paid by">
          <div className="mb-1.5 text-sm font-medium text-slate-700">Paid by</div>
          <div className="flex flex-wrap gap-2">
            {PAY_MODES.map((m) => <Chip key={m} selected={mode === m} onClick={() => setMode(m)}>{m}</Chip>)}
          </div>
        </div>
        <div>
          <label htmlFor="pay-note" className="mb-1.5 block text-sm font-medium text-slate-700">Note (optional)</label>
          <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Fonepay ref 8812, cheque no." />
        </div>
      </div>
    </Modal>
  )
}

function VoidPaymentModal({ entry, onClose, onDone }: { entry: LedgerEntry; onClose: () => void; onDone: (d: CreditLedger) => void }) {
  const [reason, setReason] = useState('')
  const save = useMutation({
    mutationFn: () => api<CreditLedger>(`/credit/payments/${entry.id}/void`, { method: 'POST', body: { reason: reason.trim() } }),
    onSuccess: onDone,
  })
  return (
    <Modal
      open
      title={`Void ${entry.reference}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Keep it</Button>
          <Button variant="danger" loading={save.isPending} disabled={!reason.trim()} onClick={() => save.mutate()}>Void payment</Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="text-sm text-slate-600">
          The {formatMoney(entry.amount)} goes back onto what the customer owes. The payment stays in the history, marked voided.
        </p>
        <div className="flex flex-wrap gap-2">
          {['Entered twice', 'Wrong amount', 'Wrong customer', 'Payment bounced'].map((r) => (
            <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>
          ))}
        </div>
        <div>
          <label htmlFor="void-reason" className="mb-1.5 block text-sm font-medium text-slate-700">Reason</label>
          <Input id="void-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
    </Modal>
  )
}
