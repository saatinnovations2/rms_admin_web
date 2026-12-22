import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import { PAY_MODES, qty, useBranchPick, useInvItems, useSuppliers, type InvItem, type Purchase } from '../../lib/inventory'
import { formatMoney } from '../../lib/format'
import { Button, Card, Chip, ErrorBanner, Field, Input, PageHeader, Select } from '../../components/ui'
import { ItemForm, ItemSelect } from '../../components/inventory'
import { SupplierForm } from './Suppliers'
import { useToast } from '../../components/toast'

interface Line { itemId: number | ''; quantity: string; rate: string }
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Enter a supplier's bill: items, rates, VAT, and how much was paid now. */
export default function NewPurchase() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { branches, branchId, setBranchId } = useBranchPick()
  const items = useInvItems()
  const suppliers = useSuppliers()
  const byId = useMemo(() => new Map((items.data ?? []).map((i) => [i.id, i])), [items.data])

  const [supplierId, setSupplierId] = useState<number | ''>('')
  const [date, setDate] = useState(today())
  const [billNo, setBillNo] = useState('')
  const [lines, setLines] = useState<Line[]>([{ itemId: '', quantity: '', rate: '' }])
  const [discount, setDiscount] = useState('')
  const [vat, setVat] = useState<0 | 13>(0)
  const [paid, setPaid] = useState<'full' | 'none' | 'part'>('full')
  const [paidPart, setPaidPart] = useState('')
  const [mode, setMode] = useState('Cash')
  const [note, setNote] = useState('')
  const [newSupplier, setNewSupplier] = useState(false)
  const [newItemFor, setNewItemFor] = useState<number | null>(null)

  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)))
  const amount = (l: Line) => Math.round(Number(l.quantity || 0) * Number(l.rate || 0) * 100) / 100
  const filled = lines.filter((l) => l.itemId !== '' && Number(l.quantity) > 0 && l.rate !== '' && Number(l.rate) >= 0)
  const sub = filled.reduce((s, l) => s + amount(l), 0)
  const disc = Math.min(Number(discount || 0), sub)
  const vatAmt = Math.round((sub - disc) * vat) / 100
  const total = Math.round((sub - disc + vatAmt) * 100) / 100
  const paidNow = paid === 'full' ? total : paid === 'none' ? 0 : Math.min(Number(paidPart || 0), total)
  const incomplete = lines.some((l) => l.itemId !== '' && !(Number(l.quantity) > 0 && l.rate !== ''))
  const missing = supplierId === '' ? 'Choose the supplier' : branchId == null ? 'Choose the branch' : filled.length === 0 ? 'Add at least one item' : incomplete ? 'Fill in quantity and rate of every item' : null

  const save = useMutation({
    mutationFn: () => api<Purchase>('/inventory/purchases', {
      method: 'POST',
      body: {
        branchId, supplierId, supplierBillNo: billNo.trim() || null, purchaseDate: date,
        lines: filled.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity), rate: Number(l.rate) })),
        discount: disc, vatPercent: vat, paidAmount: paidNow, paymentMode: paidNow > 0 ? mode : null, note: note.trim() || null,
      },
    }),
    onSuccess: (p) => {
      ;['inv-purchases', 'inv-stock', 'inv-suppliers', 'inv-costs', 'recipes', 'inv-ledger'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      toast(`Purchase #${p.id} saved · ${p.lines.length} items added to stock`)
      navigate(`/inventory/purchases/${p.id}`)
    },
  })

  return (
    <>
      <Link to="/inventory/purchases" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Purchases
      </Link>
      <PageHeader title="New purchase" description="Copy the supplier's bill. Items go into the chosen branch's stock as soon as you save." />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Supplier">
              <div className="flex gap-2">
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : '')}>
                  <option value="">Choose…</option>
                  {(suppliers.data ?? []).filter((s) => s.active || s.id === supplierId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
                <Button variant="secondary" className="shrink-0 px-2.5" title="New supplier" aria-label="New supplier" onClick={() => setNewSupplier(true)}><Plus className="size-4" /></Button>
              </div>
            </Field>
            {branches.length > 1 ? (
              <Field label="Goods went to">
                <Select value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value))}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </Field>
            ) : <div />}
            <Field label="Date on the bill">
              <Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Supplier's bill no. (optional)">
              <Input value={billNo} onChange={(e) => setBillNo(e.target.value)} />
            </Field>
          </Card>

          <Card className="p-4">
            <div className="mb-2 grid grid-cols-[1fr_7rem_7rem_7rem_auto] gap-2 text-xs font-medium text-slate-500 uppercase">
              <span>Item</span><span>Quantity</span><span>Rate (Rs.)</span><span className="text-right">Amount</span><span className="w-9" />
            </div>
            <div className="space-y-2">
              {lines.map((l, i) => {
                const it = l.itemId !== '' ? byId.get(l.itemId) : undefined
                return (
                  <div key={i} className="grid grid-cols-[1fr_7rem_7rem_7rem_auto] items-center gap-2">
                    <div className="flex gap-1">
                      <ItemSelect items={items.data ?? []} value={l.itemId} onChange={(v) => set(i, { itemId: v })} label={`Item ${i + 1}`}
                        exclude={lines.filter((_, n) => n !== i).map((x) => x.itemId).filter((x): x is number => x !== '')} />
                      <Button variant="ghost" className="shrink-0 px-2" title="New stock item" aria-label="New stock item" onClick={() => setNewItemFor(i)}><Plus className="size-4" /></Button>
                    </div>
                    <div className="flex items-center gap-1">
                      <Input type="number" min="0" step="any" inputMode="decimal" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} aria-label={`Quantity ${i + 1}`} />
                      <span className="w-8 text-xs text-slate-500">{it?.unit}</span>
                    </div>
                    <Input type="number" min="0" step="any" inputMode="decimal" value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} aria-label={`Rate ${i + 1}`}
                      placeholder={it ? `per ${it.unit}` : ''} />
                    <span className="text-right text-sm font-medium tabular-nums">{amount(l) > 0 ? formatMoney(amount(l)) : ''}</span>
                    <Button variant="ghost" className="px-2" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}>
                      <Trash2 className="size-4 text-red-600" />
                    </Button>
                  </div>
                )
              })}
            </div>
            <Button variant="secondary" className="mt-3" onClick={() => setLines((ls) => [...ls, { itemId: '', quantity: '', rate: '' }])}>
              <Plus className="size-4" /> Add line
            </Button>
          </Card>
        </div>

        <Card className="h-fit space-y-4 p-4 lg:sticky lg:top-4">
          {save.error && <ErrorBanner error={save.error} />}
          <Row label="Subtotal" value={formatMoney(sub)} />
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="disc" className="text-sm text-slate-600">Discount (Rs.)</label>
            <Input id="disc" type="number" min="0" step="any" className="w-32 text-right" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </div>
          <div className="flex items-center justify-between" role="group" aria-label="VAT">
            <span className="text-sm text-slate-600">VAT</span>
            <div className="flex gap-1.5">
              <Chip selected={vat === 0} onClick={() => setVat(0)}>None</Chip>
              <Chip selected={vat === 13} onClick={() => setVat(13)}>13%</Chip>
            </div>
          </div>
          {vat > 0 && <Row label="VAT 13%" value={formatMoney(vatAmt)} />}
          <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-semibold text-slate-900">
            <span>Total</span><span className="tabular-nums">{formatMoney(total)}</span>
          </div>
          <div role="group" aria-label="Paid now">
            <div className="mb-1.5 text-sm font-medium text-slate-700">Paid now</div>
            <div className="flex flex-wrap gap-1.5">
              <Chip selected={paid === 'full'} onClick={() => setPaid('full')}>Paid in full</Chip>
              <Chip selected={paid === 'part'} onClick={() => setPaid('part')}>Part</Chip>
              <Chip selected={paid === 'none'} onClick={() => setPaid('none')}>On credit</Chip>
            </div>
            {paid === 'part' && (
              <Input type="number" min="0" step="any" className="mt-2" value={paidPart} onChange={(e) => setPaidPart(e.target.value)} placeholder="Amount paid now" aria-label="Amount paid now" />
            )}
            {paidNow > 0 && (
              <Select className="mt-2" value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Paid by">
                {PAY_MODES.map((m) => <option key={m}>{m}</option>)}
              </Select>
            )}
            {total - paidNow > 0.004 && <p className="mt-2 text-sm text-amber-700">{formatMoney(total - paidNow)} will be owed to the supplier.</p>}
          </div>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" />
          <Button className="w-full" disabled={!!missing} loading={save.isPending} onClick={() => save.mutate()}>Save purchase</Button>
          {missing && <p className="text-center text-xs text-slate-500">{missing}</p>}
          {filled.length > 0 && !missing && (
            <p className="text-xs text-slate-500">Adds {filled.map((l) => `${qty(Number(l.quantity), byId.get(l.itemId as number)?.unit)} ${byId.get(l.itemId as number)?.name}`).join(', ')} to stock.</p>
          )}
        </Card>
      </div>
      {newSupplier && <SupplierForm supplier={null} onClose={() => setNewSupplier(false)} onSaved={(s) => { setNewSupplier(false); setSupplierId(s.id) }} />}
      {newItemFor != null && (
        <ItemForm item={null} onClose={() => setNewItemFor(null)}
          onSaved={(i: InvItem) => { set(newItemFor, { itemId: i.id }); setNewItemFor(null) }} />
      )}
    </>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-sm text-slate-600"><span>{label}</span><span className="tabular-nums">{value}</span></div>
}
