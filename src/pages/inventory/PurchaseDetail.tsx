import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, Printer } from 'lucide-react'
import { api } from '../../lib/api'
import { qty, type Purchase } from '../../lib/inventory'
import { formatMoney, formatUtcDateTime } from '../../lib/format'
import { Badge, Button, Card, Chip, ErrorBanner, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../../components/ui'
import { useToast } from '../../components/toast'

export default function PurchaseDetail() {
  const id = Number(useParams().id)
  const qc = useQueryClient()
  const toast = useToast()
  const p = useQuery({ queryKey: ['inv-purchase', id], queryFn: () => api<Purchase>(`/inventory/purchases/${id}`) })
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  const voidIt = useMutation({
    mutationFn: () => api<Purchase>(`/inventory/purchases/${id}/void`, { method: 'POST', body: { reason: reason.trim() } }),
    onSuccess: (d) => {
      qc.setQueryData(['inv-purchase', id], d)
      ;['inv-purchases', 'inv-stock', 'inv-suppliers', 'inv-ledger'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      setVoiding(false)
      toast(`Purchase #${id} voided; its items were taken back off stock`)
    },
  })
  if (p.isLoading) return <Spinner />
  if (p.error || !p.data) return <ErrorBanner error={p.error} onRetry={() => p.refetch()} />
  const d = p.data
  const due = d.total - d.paidAmount
  return (
    <>
      <Link to="/inventory/purchases" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 print:hidden">
        <ArrowLeft className="size-4" /> Purchases
      </Link>
      <PageHeader
        title={`Purchase #${d.id}`}
        description={[d.purchaseDate, d.supplierName, d.branchName, d.supplierBillNo && `supplier bill ${d.supplierBillNo}`].filter(Boolean).join(' · ')}
        actions={
          <div className="flex items-center gap-2 print:hidden">
            {d.voided ? <Badge tone="red">Voided</Badge> : due > 0.004 ? <Badge tone="amber">On credit</Badge> : <Badge tone="green">Paid</Badge>}
            <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
            {!d.voided && <Button variant="secondary" onClick={() => setVoiding(true)}><Ban className="size-4 text-red-600" /> Void</Button>}
          </div>
        }
      />
      {d.voided && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          Voided{d.voidReason ? `: ${d.voidReason}` : ''}. Its items were taken back off stock and it no longer counts as owed.
        </div>
      )}
      <Card>
        <Table head={<><Th>Item</Th><Th className="text-right">Quantity</Th><Th className="text-right">Rate</Th><Th className="text-right">Amount</Th></>}>
          {d.lines.map((l) => (
            <tr key={l.itemId}>
              <Td><Link to={`/inventory/items/${l.itemId}?branch=${d.branchId}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">{l.itemName}</Link></Td>
              <Td className="text-right tabular-nums">{qty(l.quantity, l.unit)}</Td>
              <Td className="text-right tabular-nums">{formatMoney(l.rate)}/{l.unit}</Td>
              <Td className="text-right tabular-nums">{formatMoney(l.amount)}</Td>
            </tr>
          ))}
        </Table>
        <div className="ml-auto max-w-xs space-y-1.5 p-4 text-sm">
          <Line label="Subtotal" v={d.subTotal} />
          {d.discount > 0 && <Line label="Discount" v={-d.discount} />}
          {d.vat > 0 && <Line label="VAT 13%" v={d.vat} />}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900"><span>Total</span><span className="tabular-nums">{formatMoney(d.total)}</span></div>
          <Line label={`Paid then${d.paymentMode ? ` (${d.paymentMode})` : ''}`} v={d.paidAmount} />
          {!d.voided && due > 0.004 && (
            <div className="flex justify-between font-medium text-red-700"><span>Owed on this bill</span><span className="tabular-nums">{formatMoney(due)}</span></div>
          )}
        </div>
        <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          Entered {formatUtcDateTime(d.createdAt)}{d.by ? ` by ${d.by}` : ''}{d.note ? ` · ${d.note}` : ''} ·{' '}
          <Link to={`/inventory/suppliers/${d.supplierId}`} className="text-brand-700 hover:underline print:hidden">{d.supplierName}'s account</Link>
        </div>
      </Card>
      {voiding && (
        <Modal open title={`Void purchase #${d.id}`} onClose={() => setVoiding(false)}
          footer={<><Button variant="secondary" onClick={() => setVoiding(false)}>Keep it</Button>
            <Button variant="danger" disabled={!reason.trim()} loading={voidIt.isPending} onClick={() => voidIt.mutate()}>Void purchase</Button></>}>
          <div className="space-y-4">
            {voidIt.error && <ErrorBanner error={voidIt.error} />}
            <p className="text-sm text-slate-600">Its items come off {d.branchName}'s stock again and {formatMoney(d.total - d.paidAmount)} is no longer owed to {d.supplierName}. The purchase stays in the list, marked voided.</p>
            <div className="flex flex-wrap gap-2">
              {['Entered twice', 'Wrong supplier', 'Wrong quantities', 'Goods returned'].map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>)}
            </div>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" aria-label="Reason" />
          </div>
        </Modal>
      )}
    </>
  )
}

function Line({ label, v }: { label: string; v: number }) {
  return <div className="flex justify-between text-slate-600"><span>{label}</span><span className="tabular-nums">{formatMoney(v)}</span></div>
}
