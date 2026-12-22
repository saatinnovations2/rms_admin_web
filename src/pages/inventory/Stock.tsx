import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, ClipboardCheck, History, Pencil, Plus, PackagePlus, Search, Trash } from 'lucide-react'
import { api } from '../../lib/api'
import { qty, useBranchPick, useInvItems, type InvItem, type StockList, type StockRow, type UsageRow } from '../../lib/inventory'
import { formatMoney } from '../../lib/format'
import { Badge, Button, Card, Chip, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../../components/ui'
import { BranchTabs, ItemForm } from '../../components/inventory'
import { DateRangePicker, useDateRange, ymd } from '../../components/DateRange'
import { useToast } from '../../components/toast'

type Action = { kind: 'WASTE' | 'COUNT' | 'OPENING' | 'TRANSFER'; row: StockRow }

export default function Stock() {
  const { branches, branchId, setBranchId } = useBranchPick()
  const items = useInvItems()
  const [tab, setTab] = useState<'stock' | 'usage'>('stock')
  const [search, setSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [editing, setEditing] = useState<InvItem | 'new' | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const toast = useToast()

  const stock = useQuery({
    queryKey: ['inv-stock', branchId],
    enabled: branchId != null,
    queryFn: () => api<StockList>('/inventory/stock', { query: { branchId: branchId ?? '' } }),
  })
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (stock.data?.rows ?? []).filter(
      (r) => (!lowOnly || r.low) && (!q || r.name.toLowerCase().includes(q) || (r.category ?? '').toLowerCase().includes(q)),
    )
  }, [stock.data, search, lowOnly])
  const branchName = branches.find((b) => b.id === branchId)?.name ?? ''

  return (
    <>
      <PageHeader
        title="Stock"
        description="Raw materials and prepared items in each branch. Sales take stock off by recipe; purchases and batches add it."
        actions={<Button onClick={() => setEditing('new')}><Plus className="size-4" /> New item</Button>}
      />
      <BranchTabs branches={branches} value={branchId} onChange={setBranchId} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200" role="group" aria-label="View">
          {(['stock', 'usage'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === t ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {t === 'stock' ? 'Stock now' : 'Usage report'}
            </button>
          ))}
        </div>
        {tab === 'stock' && stock.data && (
          <>
            <span className="text-sm text-slate-600">Stock value <b className="text-slate-900">{formatMoney(stock.data.totalValue)}</b></span>
            {stock.data.lowCount > 0 && (
              <Chip selected={lowOnly} onClick={() => setLowOnly(!lowOnly)}>⚠ {stock.data.lowCount} low</Chip>
            )}
            <div className="relative ml-auto w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items" className="pl-9" aria-label="Search items" />
            </div>
          </>
        )}
      </div>

      {tab === 'usage' ? (
        <Usage branchId={branchId} />
      ) : (
        <Card>
          {stock.isLoading || branchId == null ? (
            <Spinner />
          ) : stock.error ? (
            <div className="p-4"><ErrorBanner error={stock.error} onRetry={() => stock.refetch()} /></div>
          ) : (stock.data?.rows ?? []).length === 0 ? (
            <EmptyState title="No stock items yet">
              Add your raw materials (rice, chicken, oil…) and prepared items (momo filling, gravy…), then enter purchases.
            </EmptyState>
          ) : rows.length === 0 ? (
            <EmptyState title="Nothing matches" />
          ) : (
            <Table
              head={
                <>
                  <Th>Item</Th>
                  <Th className="text-right">In stock</Th>
                  <Th className="text-right">Avg cost</Th>
                  <Th className="text-right">Value</Th>
                  <Th className="text-right">Actions</Th>
                </>
              }
            >
              {rows.map((r) => {
                const item = items.data?.find((i) => i.id === r.itemId)
                return (
                  <tr key={r.itemId} className={`hover:bg-slate-50/60 ${r.active ? '' : 'opacity-60'}`}>
                    <Td>
                      <Link to={`/inventory/items/${r.itemId}?branch=${branchId}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
                        {r.name}
                      </Link>{' '}
                      {r.kind === 'PREPARED' && <Badge tone="blue">Prepared</Badge>}
                      {!r.active && <Badge tone="slate">Inactive</Badge>}
                      {r.category && <div className="text-xs text-slate-500">{r.category}</div>}
                    </Td>
                    <Td className="text-right tabular-nums">
                      <span className={r.quantity < 0 ? 'font-semibold text-red-700' : r.low ? 'font-semibold text-amber-700' : 'font-medium text-slate-900'}>
                        {qty(r.quantity, r.unit)}
                      </span>
                      {r.reorderLevel != null && <div className="text-xs text-slate-400">low at {qty(r.reorderLevel)}</div>}
                    </Td>
                    <Td className="text-right tabular-nums">{r.avgCost > 0 ? `${formatMoney(r.avgCost)}/${r.unit}` : '—'}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(r.value)}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-0.5">
                        <IconBtn title="Wasted / spoiled" onClick={() => setAction({ kind: 'WASTE', row: r })}><Trash className="size-4 text-red-600" /></IconBtn>
                        <IconBtn title="Correct after counting" onClick={() => setAction({ kind: 'COUNT', row: r })}><ClipboardCheck className="size-4" /></IconBtn>
                        <IconBtn title="Add stock (opening stock, no purchase)" onClick={() => setAction({ kind: 'OPENING', row: r })}><PackagePlus className="size-4" /></IconBtn>
                        {branches.length > 1 && (
                          <IconBtn title="Send to another branch" onClick={() => setAction({ kind: 'TRANSFER', row: r })}><ArrowRightLeft className="size-4" /></IconBtn>
                        )}
                        <Link to={`/inventory/items/${r.itemId}?branch=${branchId}`} title="History" aria-label={`History of ${r.name}`}
                          className="inline-flex items-center rounded-lg px-2 py-2 text-slate-600 hover:bg-slate-100"><History className="size-4" /></Link>
                        {item && <IconBtn title="Edit item" onClick={() => setEditing(item)}><Pencil className="size-4" /></IconBtn>}
                      </div>
                    </Td>
                  </tr>
                )
              })}
            </Table>
          )}
        </Card>
      )}

      {editing && (
        <ItemForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={(i) => { setEditing(null); toast(editing === 'new' ? `${i.name} added` : `${i.name} saved`) }} />
      )}
      {action && branchId != null && (
        <AdjustModal action={action} branchId={branchId} branchName={branchName} branches={branches}
          onClose={() => setAction(null)} onDone={(msg) => { setAction(null); toast(msg) }} />
      )}
    </>
  )
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="ghost" className="px-2" title={title} aria-label={title} onClick={onClick}>
      {children}
    </Button>
  )
}

const ACTION_TITLE = { WASTE: 'Wasted / spoiled', COUNT: 'Correct after counting', OPENING: 'Add stock', TRANSFER: 'Send to another branch' }

function AdjustModal({ action, branchId, branchName, branches, onClose, onDone }: {
  action: Action; branchId: number; branchName: string; branches: { id: number; name: string }[]
  onClose: () => void; onDone: (msg: string) => void
}) {
  const qc = useQueryClient()
  const r = action.row
  const [amount, setAmount] = useState(action.kind === 'COUNT' ? String(Math.max(r.quantity, 0)) : '')
  const [cost, setCost] = useState(r.avgCost > 0 ? String(r.avgCost) : '')
  const [note, setNote] = useState('')
  const [toBranch, setToBranch] = useState<number | ''>(branches.find((b) => b.id !== branchId)?.id ?? '')
  const v = Number(amount)
  const save = useMutation({
    mutationFn: () =>
      action.kind === 'TRANSFER'
        ? api('/inventory/transfer', { method: 'POST', body: { fromBranchId: branchId, toBranchId: toBranch, itemId: r.itemId, quantity: v, note: note.trim() || null } })
        : api('/inventory/adjust', { method: 'POST', body: { branchId, itemId: r.itemId, kind: action.kind, quantity: v, unitCost: action.kind === 'OPENING' ? Number(cost) : null, note: note.trim() || null } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inv-stock'] })
      qc.invalidateQueries({ queryKey: ['inv-moves'] })
      onDone(
        action.kind === 'WASTE' ? `${qty(v, r.unit)} ${r.name} written off`
          : action.kind === 'COUNT' ? `${r.name} corrected to ${qty(v, r.unit)}`
          : action.kind === 'OPENING' ? `${qty(v, r.unit)} ${r.name} added`
          : `${qty(v, r.unit)} ${r.name} sent to ${branches.find((b) => b.id === toBranch)?.name}`,
      )
    },
  })
  const diff = action.kind === 'COUNT' && amount !== '' ? Math.round((v - r.quantity) * 1000) / 1000 : null
  const valid = action.kind === 'COUNT' ? amount !== '' && v >= 0 && diff !== 0
    : v > 0 && (action.kind !== 'OPENING' || (cost !== '' && Number(cost) >= 0)) && (action.kind !== 'TRANSFER' || toBranch !== '')
  return (
    <Modal open title={`${ACTION_TITLE[action.kind]}: ${r.name}`} onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={action.kind === 'WASTE' ? 'danger' : 'primary'} disabled={!valid} loading={save.isPending} onClick={() => save.mutate()}>
            {action.kind === 'WASTE' ? 'Write off' : action.kind === 'COUNT' ? 'Correct stock' : action.kind === 'OPENING' ? 'Add to stock' : 'Send'}
          </Button>
        </>
      }>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          {branchName} has <b className="text-slate-900">{qty(r.quantity, r.unit)}</b>
          {r.avgCost > 0 && <> at {formatMoney(r.avgCost)}/{r.unit}</>}
        </div>
        {action.kind === 'TRANSFER' && (
          <Field label="Send to">
            <Select value={toBranch} onChange={(e) => setToBranch(e.target.value ? Number(e.target.value) : '')}>
              {branches.filter((b) => b.id !== branchId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label={action.kind === 'COUNT' ? `Counted quantity (${r.unit})` : `Quantity (${r.unit})`}
          hint={diff != null && diff !== 0 ? `Stock changes by ${diff > 0 ? '+' : ''}${qty(diff, r.unit)}` : undefined}>
          <Input type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        {action.kind === 'OPENING' && (
          <Field label={`Cost per ${r.unit} (Rs.)`} hint="Used to value the stock and price recipes">
            <Input type="number" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} />
          </Field>
        )}
        <Field label={action.kind === 'WASTE' ? 'Reason' : 'Note (optional)'}>
          <Input value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={action.kind === 'WASTE' ? 'e.g. spoiled, dropped, expired' : action.kind === 'OPENING' ? 'e.g. opening stock' : ''} />
        </Field>
      </div>
    </Modal>
  )
}

function Usage({ branchId }: { branchId: number | null }) {
  const { start, end, valid, pickerProps } = useDateRange('30d')
  const usage = useQuery({
    queryKey: ['inv-usage', branchId, ymd(start), ymd(end)],
    enabled: valid && branchId != null,
    queryFn: () => api<UsageRow[]>('/inventory/usage', { query: { branchId: branchId ?? '', from: ymd(start), to: ymd(end) } }),
  })
  const rows = usage.data ?? []
  const used = rows.reduce((s, r) => s + r.usedValue, 0)
  const wasted = rows.reduce((s, r) => s + r.wastedValue, 0)
  return (
    <>
      <DateRangePicker {...pickerProps} />
      <Card>
        {usage.isLoading ? <Spinner /> : usage.error ? (
          <div className="p-4"><ErrorBanner error={usage.error} onRetry={() => usage.refetch()} /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="No stock movement in this period" />
        ) : (
          <>
            <div className="flex flex-wrap gap-6 border-b border-slate-100 px-4 py-3 text-sm text-slate-600">
              <span>Used by sales <b className="text-slate-900">{formatMoney(used)}</b></span>
              <span>Wasted <b className="text-red-700">{formatMoney(wasted)}</b></span>
            </div>
            <Table
              head={
                <>
                  <Th>Item</Th>
                  <Th className="text-right">Bought / added</Th>
                  <Th className="text-right">Made</Th>
                  <Th className="text-right">Used by sales</Th>
                  <Th className="text-right">Used in batches</Th>
                  <Th className="text-right">Wasted</Th>
                  <Th className="text-right">Count diff.</Th>
                  <Th className="text-right">Transfers</Th>
                </>
              }
            >
              {rows.map((r) => (
                <tr key={r.itemId} className="hover:bg-slate-50/60">
                  <Td className="font-medium text-slate-900">{r.name} <span className="text-xs font-normal text-slate-500">{r.unit}</span></Td>
                  <Num v={r.purchased} />
                  <Num v={r.produced} />
                  <Num v={r.usedInSales} sub={r.usedValue} />
                  <Num v={r.usedInProduction} />
                  <Num v={r.wasted} sub={r.wastedValue} red />
                  <Num v={r.countDifference} signed />
                  <Num v={r.transferred} signed />
                </tr>
              ))}
            </Table>
          </>
        )}
      </Card>
    </>
  )
}

function Num({ v, sub, red, signed }: { v: number; sub?: number; red?: boolean; signed?: boolean }) {
  if (Math.abs(v) < 0.0005) return <Td className="text-right text-slate-300">—</Td>
  return (
    <Td className={`text-right tabular-nums ${red ? 'text-red-700' : ''}`}>
      {signed && v > 0 ? '+' : ''}{qty(v)}
      {sub != null && sub !== 0 && <div className="text-xs text-slate-400">{formatMoney(sub)}</div>}
    </Td>
  )
}
