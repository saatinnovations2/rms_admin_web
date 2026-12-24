import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, Printer } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { normalizeBill } from '../lib/types'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, ErrorBanner, Field, Modal, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { BillPrint } from '../components/BillPrint'
import { useOrganization } from './Dashboard'

export default function BillDetail() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const { name } = useAuth()
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  const org = useOrganization()

  const bill = useQuery({
    queryKey: ['bill', id],
    queryFn: async () => normalizeBill(await api<Record<string, unknown>>(`/bills/${id}`)),
  })
  const voidBill = useMutation({
    mutationFn: () => api('/bills/void', { method: 'POST', body: { billId: Number(id), reason: reason.trim(), voidedBy: name ?? '' } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bill', id] })
      qc.invalidateQueries({ queryKey: ['bills'] })
      qc.invalidateQueries({ queryKey: ['stat-day'] })
      setVoiding(false)
      toast('Bill voided')
    },
  })

  if (bill.isLoading) return <Spinner />
  if (bill.error) return <ErrorBanner error={bill.error} onRetry={() => bill.refetch()} />
  const b = bill.data!

  return (
    <>
      {/* Printed: the bill in the IRD layout (heading from the Organization page) */}
      <div className="hidden print:block">
        <BillPrint
          bill={b}
          printedBy={name}
          org={{
            name: org.data?.name || b.organizationName,
            address: org.data?.address || b.organizationAddress,
            contactNumber: org.data?.contactNumber,
            panNumber: org.data?.panNumber || b.organizationPan,
            billTitle: org.data?.billTitle,
            billFooter: org.data?.billFooter,
          }}
        />
      </div>
      <div className="print:hidden">
      <Link to="/bills" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 print:hidden">
        <ArrowLeft className="size-4" /> All bills
      </Link>
      <PageHeader
        title={b.invoiceNumber || `Bill #${b.id}`}
        description={`${formatUtcDateTime(b.billDate)} · ${b.branchName}${b.terminal ? ` · Terminal ${b.terminal}` : ''}`}
        actions={
          <div className="flex gap-2 print:hidden">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
            {!b.isVoid && (
              <Button variant="danger" onClick={() => setVoiding(true)}>
                <Ban className="size-4" /> Void bill
              </Button>
            )}
          </div>
        }
      />
      {b.isVoid && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
          <div className="font-medium">This bill has been voided.</div>
          {(b.voidReason || b.voidedBy) && (
            <div className="mt-1">
              {b.voidReason && <>Reason: <b>{b.voidReason}</b></>}
              {b.voidedBy && <> · by {b.voidedBy}</>}
              {b.voidedAt && <> · {formatUtcDateTime(b.voidedAt)}</>}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Table
            head={
              <>
                <Th>Item</Th>
                <Th>Group</Th>
                <Th className="text-right">Qty</Th>
                <Th className="text-right">Price</Th>
                <Th className="text-right">Amount</Th>
              </>
            }
          >
            {b.items.map((i, idx) => (
              <tr key={idx}>
                <Td className="font-medium text-slate-900">{i.itemName}</Td>
                <Td>{i.group || '—'}</Td>
                <Td className="text-right tabular-nums">{i.quantity}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.price)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.price * i.quantity)}</Td>
              </tr>
            ))}
          </Table>
          <dl className="space-y-1 border-t border-slate-100 p-4 text-sm">
            <Row label="Sub total" value={formatMoney(b.subTotal)} />
            {b.discountAmount - b.loyaltyDiscount > 0.004 && (
              <Row label="Discount" value={`− ${formatMoney(b.discountAmount - b.loyaltyDiscount)}`} />
            )}
            <Row label="Taxable amount" value={formatMoney(Math.max(0, b.subTotal - (b.discountAmount - b.loyaltyDiscount)))} />
            <Row label="VAT 13%" value={formatMoney(b.taxAmount)} />
            {b.loyaltyDiscount > 0 && (
              <Row label={`Loyalty (${b.pointsRedeemed} points)`} value={`− ${formatMoney(b.loyaltyDiscount)}`} />
            )}
            <Row label="Grand total" value={formatMoney(b.grandTotal)} strong />
          </dl>
        </Card>
        <Card className="space-y-4 p-5 text-sm">
          <Info label="Status" value={b.isVoid ? <Badge tone="red">Void</Badge> : <Badge tone="green">Paid</Badge>} />
          <Info label="Payment mode" value={b.payments.length > 1
            ? <span className="text-right">{b.payments.map((p) => <span key={p.mode} className="block">{p.mode === 'Credit' ? 'Credit (owed)' : p.mode} {formatMoney(p.amount)}</span>)}</span>
            : b.paymentMode || '—'} />
          {b.creditAmount > 0 && b.payments.length > 1 && <Info label="Owed by customer" value={<b className="text-amber-700">{formatMoney(b.creditAmount)}</b>} />}
          {(b.pointsEarned > 0 || b.pointsRedeemed > 0) && (
            <Info
              label="Loyalty points"
              value={
                b.customerId ? (
                  <Link to={`/customers/${b.customerId}/loyalty`} className="text-brand-700 hover:underline">
                    {[b.pointsEarned > 0 && `+${b.pointsEarned} earned`, b.pointsRedeemed > 0 && `${b.pointsRedeemed} used`].filter(Boolean).join(' · ')}
                  </Link>
                ) : (
                  [b.pointsEarned > 0 && `+${b.pointsEarned} earned`, b.pointsRedeemed > 0 && `${b.pointsRedeemed} used`].filter(Boolean).join(' · ')
                )
              }
            />
          )}
          <Info label="Fiscal year" value={b.fiscalYear || '—'} />
          <Info label="Customer" value={b.customer || 'Walk-in'} />
          {b.customerPan && <Info label="Customer PAN" value={b.customerPan} />}
          {b.customerAddress && <Info label="Customer address" value={b.customerAddress} />}
        </Card>
      </div>

      </div>

      <Modal
        open={voiding}
        title="Void this bill?"
        onClose={() => setVoiding(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoiding(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={voidBill.isPending} disabled={!reason.trim()} onClick={() => voidBill.mutate()}>
              Void bill
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {b.invoiceNumber} ({formatMoney(b.grandTotal)}) will be marked void and removed from sales totals. This can't be undone.
          </p>
          {voidBill.error && <ErrorBanner error={voidBill.error} />}
          <Field label="Reason">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              placeholder="e.g. Customer returned the order"
            />
          </Field>
        </div>
      </Modal>
    </>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'pt-1 text-base font-semibold text-slate-900' : 'text-slate-600'}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}
function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-500 uppercase">{label}</div>
      <div className="mt-0.5 text-slate-900">{value}</div>
    </div>
  )
}
