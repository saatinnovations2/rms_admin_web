import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import { qty, useInvItems, type InvItem, type PreparedRecipe, type ProductRecipe, type RecipeLineView } from '../../lib/inventory'
import { formatMoney } from '../../lib/format'
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../../components/ui'
import { ItemSelect } from '../../components/inventory'
import { useToast } from '../../components/toast'

type Editing = { kind: 'product'; recipe: ProductRecipe } | { kind: 'prepared'; recipe: PreparedRecipe }

/** Bill of materials: what one portion of a dish, or one batch of a prepared item, uses. */
export default function Recipes() {
  const [tab, setTab] = useState<'dishes' | 'prepared'>('dishes')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const items = useInvItems()
  const dishes = useQuery({ queryKey: ['recipes', 'products'], queryFn: () => api<ProductRecipe[]>('/inventory/recipes/products') })
  const prepared = useQuery({ queryKey: ['recipes', 'prepared'], queryFn: () => api<PreparedRecipe[]>('/inventory/recipes/prepared') })
  const q = search.trim().toLowerCase()
  const dishRows = useMemo(() => (dishes.data ?? []).filter((d) => !q || d.name.toLowerCase().includes(q) || d.group.toLowerCase().includes(q)), [dishes.data, q])
  const withRecipe = (dishes.data ?? []).filter((d) => d.lines.length > 0).length

  return (
    <>
      <PageHeader
        title="Recipes"
        description="What each dish uses per portion, and what each prepared item uses per batch. Bills take these off stock."
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200" role="group" aria-label="Recipes">
          {(['dishes', 'prepared'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === t ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {t === 'dishes' ? 'Menu dishes' : 'Prepared items (batches)'}
            </button>
          ))}
        </div>
        {tab === 'dishes' && dishes.data && (
          <span className="text-sm text-slate-500">{withRecipe} of {dishes.data.length} dishes have a recipe</span>
        )}
        <div className="relative ml-auto w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="pl-9" aria-label="Search recipes" />
        </div>
      </div>

      {tab === 'dishes' ? (
        <Card>
          {dishes.isLoading ? <Spinner /> : dishes.error ? (
            <div className="p-4"><ErrorBanner error={dishes.error} onRetry={() => dishes.refetch()} /></div>
          ) : dishRows.length === 0 ? <EmptyState title="No dishes" /> : (
            <Table head={<><Th>Dish</Th><Th>Uses</Th><Th className="text-right">Price</Th><Th className="text-right">Cost</Th><Th className="text-right">Food cost</Th></>}>
              {dishRows.map((d) => (
                <tr key={d.productId} className="cursor-pointer hover:bg-slate-50/60" onClick={() => setEditing({ kind: 'product', recipe: d })}>
                  <Td>
                    <span className="font-medium text-slate-900">{d.name}</span> {!d.active && <Badge tone="slate">Inactive</Badge>}
                    <div className="text-xs text-slate-500">{d.group}</div>
                  </Td>
                  <Td className="max-w-md text-sm">
                    {d.lines.length === 0 ? <span className="text-brand-700">+ Add recipe</span> : <LinesText lines={d.lines} />}
                  </Td>
                  <Td className="text-right tabular-nums">{formatMoney(d.price)}</Td>
                  <Td className="text-right tabular-nums">{d.lines.length ? formatMoney(d.cost) : '—'}</Td>
                  <Td className="text-right"><FoodCost pct={d.foodCostPercent} /></Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      ) : (
        <Card>
          {prepared.isLoading ? <Spinner /> : prepared.error ? (
            <div className="p-4"><ErrorBanner error={prepared.error} onRetry={() => prepared.refetch()} /></div>
          ) : (prepared.data ?? []).length === 0 ? (
            <EmptyState title="No prepared items yet">Add one on the Stock page (New item → Prepared in kitchen), e.g. momo filling.</EmptyState>
          ) : (
            <Table head={<><Th>Prepared item</Th><Th>One batch</Th><Th>Uses</Th><Th className="text-right">Batch cost</Th><Th className="text-right">Cost per unit</Th></>}>
              {(prepared.data ?? []).filter((p) => !q || p.name.toLowerCase().includes(q)).map((p) => (
                <tr key={p.itemId} className="cursor-pointer hover:bg-slate-50/60" onClick={() => setEditing({ kind: 'prepared', recipe: p })}>
                  <Td className="font-medium text-slate-900">{p.name}</Td>
                  <Td className="tabular-nums">{p.batchYield ? `makes ${qty(p.batchYield, p.unit)}` : '—'}</Td>
                  <Td className="max-w-md text-sm">{p.lines.length === 0 ? <span className="text-brand-700">+ Add batch recipe</span> : <LinesText lines={p.lines} />}</Td>
                  <Td className="text-right tabular-nums">{p.lines.length ? formatMoney(p.batchCost) : '—'}</Td>
                  <Td className="text-right tabular-nums">{p.unitCost != null ? `${formatMoney(p.unitCost)}/${p.unit}` : '—'}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
      {editing && <RecipeEditor editing={editing} items={items.data ?? []} onClose={() => setEditing(null)} />}
    </>
  )
}

function LinesText({ lines }: { lines: RecipeLineView[] }) {
  return <span className="text-slate-600">{lines.map((l) => `${l.itemName} ${qty(l.quantity, l.unit)}`).join(' · ')}</span>
}

function FoodCost({ pct }: { pct: number | null }) {
  if (pct == null) return <span className="text-slate-300">—</span>
  const tone = pct > 40 ? 'red' : pct > 32 ? 'amber' : 'green'
  return <Badge tone={tone}>{pct}%</Badge>
}

interface Line { itemId: number | ''; quantity: string }

function RecipeEditor({ editing, items, onClose }: { editing: Editing; items: InvItem[]; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const isDish = editing.kind === 'product'
  const r = editing.recipe
  const name = r.name
  const [lines, setLines] = useState<Line[]>(r.lines.length ? r.lines.map((l) => ({ itemId: l.itemId, quantity: String(l.quantity) })) : [{ itemId: '', quantity: '' }])
  const [yieldQty, setYieldQty] = useState(editing.kind === 'prepared' && editing.recipe.batchYield ? String(editing.recipe.batchYield) : '')
  const costs = useQuery({ queryKey: ['inv-costs'], queryFn: () => api<Record<string, number>>('/inventory/costs') })
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const unitOf = editing.kind === 'prepared' ? editing.recipe.unit : ''

  const filled = lines.filter((l) => l.itemId !== '' && Number(l.quantity) > 0)
  const total = filled.reduce((s, l) => s + Number(l.quantity) * (costs.data?.[String(l.itemId)] ?? 0), 0)
  const price = editing.kind === 'product' ? editing.recipe.price : 0
  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)))
  const incomplete = lines.some((l) => (l.itemId === '') !== (l.quantity === '') || (l.quantity !== '' && !(Number(l.quantity) > 0)))

  const save = useMutation({
    mutationFn: () => {
      const body = { lines: filled.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) })), batchYield: isDish ? null : Number(yieldQty) }
      return isDish
        ? api(`/inventory/recipes/products/${(editing.recipe as ProductRecipe).productId}`, { method: 'PUT', body })
        : api(`/inventory/recipes/prepared/${(editing.recipe as PreparedRecipe).itemId}`, { method: 'PUT', body })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recipes'] })
      qc.invalidateQueries({ queryKey: ['inv-items'] })
      toast(filled.length ? `Recipe of ${name} saved` : `Recipe of ${name} removed`)
      onClose()
    },
  })

  return (
    <Modal open wide title={isDish ? `Recipe: ${name} (per portion)` : `Batch recipe: ${name}`} onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-sm text-slate-600">
            {filled.length > 0 && (
              <>
                {isDish ? 'Cost per portion' : 'Cost per batch'} <b className="text-slate-900">{formatMoney(total)}</b>
                {isDish && price > 0 && <> · food cost <b className="text-slate-900">{Math.round((total / price) * 1000) / 10}%</b> of {formatMoney(price)}</>}
                {!isDish && Number(yieldQty) > 0 && <> · {formatMoney(total / Number(yieldQty))}/{unitOf}</>}
              </>
            )}
          </span>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={incomplete || (!isDish && !(Number(yieldQty) > 0))} onClick={() => save.mutate()}>Save recipe</Button>
        </>
      }>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        {!isDish && (
          <Field label={`One batch makes (${unitOf})`} hint="e.g. 5 kg of filling from the ingredients below">
            <Input type="number" min="0" step="any" value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} className="max-w-40" />
          </Field>
        )}
        <div>
          <div className="mb-1.5 text-sm font-medium text-slate-700">
            {isDish ? 'Ingredients for one portion' : 'Raw materials for one batch'}
          </div>
          <div className="space-y-2">
            {lines.map((l, i) => {
              const it = l.itemId !== '' ? byId.get(l.itemId) : undefined
              const uc = l.itemId !== '' ? costs.data?.[String(l.itemId)] : undefined
              return (
                <div key={i} className="grid grid-cols-[1fr_8rem_6rem_auto] items-center gap-2">
                  <ItemSelect items={items} value={l.itemId} onChange={(v) => set(i, { itemId: v })} label={`Ingredient ${i + 1}`}
                    kinds={isDish ? ['RAW', 'PREPARED'] : ['RAW']}
                    exclude={lines.filter((_, n) => n !== i).map((x) => x.itemId).filter((x): x is number => x !== '')} />
                  <div className="flex items-center gap-1">
                    <Input type="number" min="0" step="any" inputMode="decimal" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })}
                      aria-label={`Quantity ${i + 1}`} placeholder="Qty" />
                    <span className="w-10 text-xs text-slate-500">{it?.unit ?? ''}</span>
                  </div>
                  <span className="text-right text-sm text-slate-600 tabular-nums">
                    {uc != null && Number(l.quantity) > 0 ? formatMoney(uc * Number(l.quantity)) : ''}
                  </span>
                  <Button variant="ghost" className="px-2" aria-label={`Remove ingredient ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}>
                    <Trash2 className="size-4 text-red-600" />
                  </Button>
                </div>
              )
            })}
          </div>
          <Button variant="secondary" className="mt-2" onClick={() => setLines((ls) => [...ls, { itemId: '', quantity: '' }])}>
            <Plus className="size-4" /> Add ingredient
          </Button>
          {isDish && (
            <p className="mt-3 text-xs text-slate-500">
              Use the item's own unit: 0.15 kg chicken, 0.01 l oil, 10 pcs momo wrappers. A dish can use prepared items, e.g. 0.12 kg momo filling.
            </p>
          )}
          {items.length === 0 && <p className="mt-2 text-sm text-amber-700">Add stock items first on the Stock page.</p>}
        </div>
      </div>
    </Modal>
  )
}
