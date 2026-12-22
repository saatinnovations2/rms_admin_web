import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Gift } from 'lucide-react'
import { api } from '../lib/api'
import { describeRate, ENTRY_LABEL, type LoyaltyLedger } from '../lib/loyalty'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, Chip, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'

/** A customer's loyalty points: balance, every point earned or used, and hand adjustments. */
export default function CustomerLoyalty() {
  const id = Number(useParams().id)
  const qc = useQueryClient()
  const toast = useToast()
  const [adjusting, setAdjusting] = useState(false)
  const ledger = useQuery({
    queryKey: ['loyalty', id],
    queryFn: () => api<LoyaltyLedger>(`/loyalty/customers/${id}`),
  })

  if (ledger.isLoading) return <Spinner />
  if (ledger.error || !ledger.data) return <ErrorBanner error={ledger.error} onRetry={() => ledger.refetch()} />
  const l = ledger.data

  return (
    <>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <PageHeader
        title={`${l.customerName} · loyalty points`}
        description={[l.phone, l.settings.enabled ? describeRate(l.settings) : 'Loyalty points are turned off'].filter(Boolean).join(' · ')}
        actions={
          <Button variant="secondary" onClick={() => setAdjusting(true)}>
            <Gift className="size-4" /> Add or take off points
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Tile label="Points now" value={l.points.toLocaleString()} sub={`Worth ${formatMoney(l.value)}`} strong />
        <Tile label="Earned in total" value={l.totalEarned.toLocaleString()} />
        <Tile label="Used or taken off" value={l.totalUsed.toLocaleString()} />
      </div>
      <Card>
        <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">History</div>
        {l.entries.length === 0 ? (
          <EmptyState title="No points yet">Points appear here when this customer is chosen on a bill.</EmptyState>
        ) : (
          <Table
            head={
              <>
                <Th>When</Th>
                <Th>What</Th>
                <Th>Bill</Th>
                <Th className="text-right">Points</Th>
                <Th className="text-right">Balance</Th>
                <Th>By</Th>
              </>
            }
          >
              {l.entries.map((e) => (
                <tr key={e.id}>
                  <Td className="whitespace-nowrap">{formatUtcDateTime(e.createdAt)}</Td>
                  <Td>
                    <Badge tone={e.points > 0 ? 'green' : 'amber'}>{ENTRY_LABEL[e.type] ?? e.type}</Badge>
                    {e.note && <div className="mt-0.5 text-xs text-slate-500">{e.note}</div>}
                  </Td>
                  <Td>
                    {e.billId ? (
                      <Link to={`/bills/${e.billId}`} className="text-brand-700 hover:underline">{e.billNumber ?? `#${e.billId}`}</Link>
                    ) : (e.billNumber ?? '—')}
                  </Td>
                  <Td className={`text-right font-medium tabular-nums ${e.points > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {e.points > 0 ? `+${e.points}` : e.points}
                  </Td>
                  <Td className="text-right tabular-nums">{e.balanceAfter}</Td>
                  <Td className="text-slate-500">{e.createdBy ?? '—'}</Td>
                </tr>
              ))}
          </Table>
        )}
      </Card>
      {adjusting && (
        <AdjustModal
          ledger={l}
          onClose={() => setAdjusting(false)}
          onDone={(d, pts) => {
            qc.setQueryData(['loyalty', id], d)
            qc.invalidateQueries({ queryKey: ['customers'] })
            toast(`${pts > 0 ? 'Added' : 'Took off'} ${Math.abs(pts)} points`)
          }}
        />
      )}
    </>
  )
}

function Tile({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <Card className="p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${strong ? 'text-brand-700' : 'text-slate-900'}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Card>
  )
}

function AdjustModal({ ledger, onClose, onDone }: {
  ledger: LoyaltyLedger; onClose: () => void; onDone: (d: LoyaltyLedger, points: number) => void
}) {
  const [add, setAdd] = useState(true)
  const [points, setPoints] = useState('')
  const [note, setNote] = useState('')
  const n = Math.floor(Number(points))
  const signed = add ? n : -n
  const bad = !(n > 0) ? 'Enter the points'
    : !add && n > ledger.points ? `${ledger.customerName} has only ${ledger.points} points`
    : !note.trim() ? 'Write why'
    : null
  const save = useMutation({
    mutationFn: () => api<LoyaltyLedger>(`/loyalty/customers/${ledger.customerId}/adjust`, {
      method: 'POST', body: { points: signed, note: note.trim() },
    }),
    onSuccess: (d) => { onDone(d, signed); onClose() },
  })
  return (
    <Modal
      open
      title={`Points of ${ledger.customerName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!!bad} onClick={() => save.mutate()}>
            {add ? 'Add' : 'Take off'} {n > 0 ? `${n} points` : 'points'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="flex gap-2">
          <Chip selected={add} onClick={() => setAdd(true)}>Add points</Chip>
          <Chip selected={!add} onClick={() => setAdd(false)}>Take off points</Chip>
        </div>
        <Field label="Points" hint={`Has ${ledger.points} now`}>
          <Input type="number" min="1" step="1" value={points} onChange={(e) => setPoints(e.target.value)} autoFocus />
        </Field>
        <Field label="Why" hint="e.g. Welcome gift, birthday, correction">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {bad && points !== '' && <p className="text-sm text-red-700">{bad}</p>}
      </div>
    </Modal>
  )
}
