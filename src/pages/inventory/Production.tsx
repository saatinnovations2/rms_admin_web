import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CookingPot } from 'lucide-react'
import { api } from '../../lib/api'
import { qty, useBranchPick, type PreparedRecipe, type ProductionView, type StockList } from '../../lib/inventory'
import { formatMoney, formatUtcDateTime } from '../../lib/format'
import { Button, Card, Chip, EmptyState, ErrorBanner, Field, Input, PageHeader, Select, Spinner, Table, Td, Th } from '../../components/ui'
import { BranchTabs } from '../../components/inventory'
import { useToast } from '../../components/toast'

/** Make a batch of a prepared item: its raw materials come off stock, the prepared item goes on. */
export default function Production() {
  const { branches, branchId, setBranchId } = useBranchPick()
  const qc = useQueryClient()
  const toast = useToast()
  const recipes = useQuery({ queryKey: ['recipes', 'prepared', branchId], enabled: branchId != null,
    queryFn: () => api<PreparedRecipe[]>('/inventory/recipes/prepared', { query: { branchId: branchId ?? '' } }) })
  const stock = useQuery({ queryKey: ['inv-stock', branchId], enabled: branchId != null,
    queryFn: () => api<StockList>('/inventory/stock', { query: { branchId: branchId ?? '' } }) })
  const history = useQuery({ queryKey: ['inv-productions', branchId], enabled: branchId != null,
    queryFn: () => api<ProductionView[]>('/inventory/productions', { query: { branchId: branchId ?? '' } }) })

  const ready = (recipes.data ?? []).filter((r) => r.lines.length > 0 && (r.batchYield ?? 0) > 0)
  const [itemId, setItemId] = useState<number | ''>('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const recipe = ready.find((r) => r.itemId === itemId)
  const made = Number(amount)
  const factor = recipe && made > 0 ? made / (recipe.batchYield ?? 1) : 0
  const onHand = useMemo(() => new Map((stock.data?.rows ?? []).map((r) => [r.itemId, r.quantity])), [stock.data])
  const short = recipe ? recipe.lines.filter((l) => (onHand.get(l.itemId) ?? 0) < l.quantity * factor - 0.0005) : []

  const save = useMutation({
    mutationFn: () => api<ProductionView>('/inventory/productions', { method: 'POST', body: { branchId, itemId, quantity: made, note: note.trim() || null } }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['inv-stock'] })
      qc.invalidateQueries({ queryKey: ['inv-productions'] })
      qc.invalidateQueries({ queryKey: ['recipes'] })
      toast(`Made ${qty(p.quantity, p.unit)} ${p.itemName} · cost ${formatMoney(p.unitCost)}/${p.unit}`)
      setAmount('')
      setNote('')
    },
  })

  return (
    <>
      <PageHeader title="Production" description="Record batches made in the kitchen (momo filling, gravy, dough…). Raw materials come off stock and the prepared item goes on, at its real cost." />
      <BranchTabs branches={branches} value={branchId} onChange={setBranchId} />
      <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
        <Card className="p-4">
          <h2 className="mb-3 font-semibold text-slate-900">Make a batch</h2>
          {recipes.isLoading ? <Spinner /> : ready.length === 0 ? (
            <p className="text-sm text-slate-600">No prepared item has a batch recipe yet. Set one up under <b>Recipes → Prepared items</b>.</p>
          ) : (
            <div className="space-y-4">
              {save.error && <ErrorBanner error={save.error} />}
              <Field label="Prepared item">
                <Select value={itemId} onChange={(e) => { setItemId(e.target.value ? Number(e.target.value) : ''); setAmount('') }}>
                  <option value="">Choose…</option>
                  {ready.map((r) => <option key={r.itemId} value={r.itemId}>{r.name}</option>)}
                </Select>
              </Field>
              {recipe && (
                <>
                  <div>
                    <label htmlFor="made" className="mb-1.5 block text-sm font-medium text-slate-700">Quantity made ({recipe.unit})</label>
                    <Input id="made" type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[0.5, 1, 2, 3].map((b) => (
                        <Chip key={b} selected={Math.abs(made - b * (recipe.batchYield ?? 0)) < 0.0005}
                          onClick={() => setAmount(String(Math.round(b * (recipe.batchYield ?? 0) * 1000) / 1000))}>
                          {b === 0.5 ? '½' : b} batch{b > 1 ? 'es' : ''}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  {made > 0 && (
                    <div className="rounded-lg ring-1 ring-slate-200">
                      <div className="border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-500 uppercase">Will use</div>
                      {recipe.lines.map((l) => {
                        const need = l.quantity * factor
                        const have = onHand.get(l.itemId) ?? 0
                        return (
                          <div key={l.itemId} className="flex justify-between px-3 py-1.5 text-sm">
                            <span>{l.itemName}</span>
                            <span className="tabular-nums">
                              {qty(need, l.unit)}{' '}
                              <span className={have < need ? 'text-red-600' : 'text-slate-400'}>(have {qty(have)})</span>
                            </span>
                          </div>
                        )
                      })}
                      <div className="flex justify-between border-t border-slate-100 px-3 py-2 text-sm font-medium">
                        <span>Estimated cost</span>
                        <span className="tabular-nums">{formatMoney(recipe.batchCost * factor)}</span>
                      </div>
                    </div>
                  )}
                  {short.length > 0 && (
                    <p className="text-sm text-amber-700">Stock shows less {short.map((s) => s.itemName).join(', ')} than needed. You can still save; stock will go below zero until the purchase is entered.</p>
                  )}
                  <Field label="Note (optional)">
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. morning prep" />
                  </Field>
                  <Button className="w-full" disabled={!(made > 0)} loading={save.isPending} onClick={() => save.mutate()}>
                    <CookingPot className="size-4" /> Save batch
                  </Button>
                </>
              )}
            </div>
          )}
        </Card>
        <Card>
          <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Recent batches</div>
          {history.isLoading ? <Spinner /> : history.error ? (
            <div className="p-4"><ErrorBanner error={history.error} onRetry={() => history.refetch()} /></div>
          ) : (history.data ?? []).length === 0 ? <EmptyState title="No batches yet" /> : (
            <Table head={<><Th>When</Th><Th>Made</Th><Th className="text-right">Cost</Th><Th>By</Th></>}>
              {(history.data ?? []).map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <Td className="whitespace-nowrap">{formatUtcDateTime(p.at)}</Td>
                  <Td>
                    <span className="font-medium text-slate-900">{qty(p.quantity, p.unit)} {p.itemName}</span>
                    {p.note && <div className="text-xs text-slate-500">{p.note}</div>}
                  </Td>
                  <Td className="text-right tabular-nums">{formatMoney(p.totalCost)}<div className="text-xs text-slate-400">{formatMoney(p.unitCost)}/{p.unit}</div></Td>
                  <Td className="text-sm">{p.by ?? '—'}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  )
}
