import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import { DAYS, DAY_LABEL, useCombos, useHappyHours, type Combo, type HappyHour } from '../lib/promo'
import { normalizeProduct, type Page, type Product } from '../lib/types'
import { formatMoney } from '../lib/format'
import { Badge, Button, Card, Chip, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { useBranches } from './Branches'

function useAllProducts() {
  return useQuery({
    queryKey: ['products', 'all-for-promo'],
    queryFn: async () =>
      ((await api<Page<Record<string, unknown>[]>>('/products', { query: { page: 1, pageSize: 1000 } })).data ?? []).map(normalizeProduct),
  })
}

/** Happy hours and combos. */
export default function Promotions() {
  const [tab, setTab] = useState<'hh' | 'combo'>('hh')
  return (
    <>
      <PageHeader title="Offers" description="Happy hours lower prices automatically at set times. Combos sell several dishes together at one price." />
      <div className="mb-4 inline-flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200" role="group" aria-label="Show">
        {([['hh', 'Happy hours'], ['combo', 'Combos']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === id ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'hh' ? <HappyHours /> : <Combos />}
    </>
  )
}

// ---------------------------------------------------------------- happy hours

function HappyHours() {
  const qc = useQueryClient()
  const toast = useToast()
  const list = useHappyHours()
  const [editing, setEditing] = useState<HappyHour | 'new' | null>(null)
  const [deleting, setDeleting] = useState<HappyHour | null>(null)
  const del = useMutation({
    mutationFn: (h: HappyHour) => api(`/happy-hours/${h.id}/delete`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['happy-hours'] }); setDeleting(null); toast('Happy hour deleted') },
  })
  const rows = list.data ?? []
  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button onClick={() => setEditing('new')}><Plus className="size-4" /> New happy hour</Button>
      </div>
      <Card>
        {list.isLoading ? <Spinner /> : list.error ? <div className="p-4"><ErrorBanner error={list.error} onRetry={() => list.refetch()} /></div>
          : rows.length === 0 ? <EmptyState title="No happy hours yet">For example: 20% off all drinks, 4–7 pm, every day.</EmptyState> : (
            <Table head={<><Th>Name</Th><Th>When</Th><Th>Discount</Th><Th>On</Th><Th>Status</Th><Th className="text-right" /></>}>
              {rows.map((h) => (
                <tr key={h.id}>
                  <Td className="font-medium text-slate-900">{h.name}{h.branchName && <div className="text-xs font-normal text-slate-500">{h.branchName} only</div>}</Td>
                  <Td className="whitespace-nowrap">
                    {h.startTime}–{h.endTime}
                    <div className="text-xs text-slate-500">{h.days.length === 7 ? 'Every day' : h.days.map((d) => DAY_LABEL[d]).join(', ')}</div>
                  </Td>
                  <Td className="font-semibold text-brand-700">{h.percent}% off</Td>
                  <Td className="max-w-xs text-sm">{h.scope === 'ALL' ? 'Everything' : h.scope === 'GROUPS' ? h.groups.join(', ') : `${h.productIds.length} item${h.productIds.length === 1 ? '' : 's'}`}</Td>
                  <Td>{!h.active ? <Badge tone="slate">Off</Badge> : h.runningNow ? <Badge tone="green">On now</Badge> : <Badge tone="blue">Scheduled</Badge>}</Td>
                  <Td className="text-right">
                    <Button variant="ghost" aria-label={`Edit ${h.name}`} onClick={() => setEditing(h)}><Pencil className="size-4" /></Button>
                    <Button variant="ghost" aria-label={`Delete ${h.name}`} onClick={() => setDeleting(h)}><Trash2 className="size-4 text-red-600" /></Button>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
      <p className="mt-3 text-sm text-slate-500">Prices change by themselves on the POS, the admin panel and the table QR menu. Times are Nepal time.</p>
      {editing && <HappyHourModal initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} title={`Delete ${deleting?.name}?`} message="Prices go back to normal for these items."
        confirmLabel="Delete" danger loading={del.isPending} onConfirm={() => deleting && del.mutate(deleting)} onClose={() => setDeleting(null)} />
    </>
  )
}

function HappyHourModal({ initial, onClose }: { initial: HappyHour | null; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const branches = useBranches().data ?? []
  const products = useAllProducts()
  const [name, setName] = useState(initial?.name ?? 'Happy hour')
  const [days, setDays] = useState<string[]>(initial?.days ?? [...DAYS])
  const [start, setStart] = useState(initial?.startTime ?? '16:00')
  const [end, setEnd] = useState(initial?.endTime ?? '19:00')
  const [percent, setPercent] = useState(String(initial?.percent ?? 20))
  const [scope, setScope] = useState<HappyHour['scope']>(initial?.scope ?? 'GROUPS')
  const [groups, setGroups] = useState<string[]>(initial?.groups ?? [])
  const [productIds, setProductIds] = useState<number[]>(initial?.productIds ?? [])
  const [branchId, setBranchId] = useState(initial?.branchId ? String(initial.branchId) : '')
  const [active, setActive] = useState(initial?.active ?? true)
  const [search, setSearch] = useState('')
  const allGroups = useMemo(() => [...new Set((products.data ?? []).map((p) => p.productGroup).filter(Boolean))].sort(), [products.data])
  const shown = (products.data ?? []).filter((p) => !search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 40)
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const save = useMutation({
    mutationFn: () => {
      const body = { name, days, startTime: start, endTime: end, percent: Number(percent), scope, groups, productIds, branchId: branchId ? Number(branchId) : null, active }
      return initial ? api(`/happy-hours/${initial.id}`, { method: 'PUT', body }) : api('/happy-hours', { method: 'POST', body })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['happy-hours'] }); toast('Happy hour saved'); onClose() },
  })
  const overnight = start > end
  return (
    <Modal open title={initial ? 'Edit happy hour' : 'New happy hour'} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
    </>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div role="group" aria-label="Days">
          <div className="mb-1.5 text-sm font-medium text-slate-700">Days</div>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => <Chip key={d} selected={days.includes(d)} onClick={() => setDays((x) => toggle(x, d))}>{DAY_LABEL[d]}</Chip>)}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="From"><Input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="To" hint={overnight ? 'Runs past midnight' : undefined}><Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
          <Field label="Discount %"><Input type="number" min="1" max="90" value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
        </div>
        <div role="group" aria-label="Applies to">
          <div className="mb-1.5 text-sm font-medium text-slate-700">Applies to</div>
          <div className="flex flex-wrap gap-2">
            <Chip selected={scope === 'GROUPS'} onClick={() => setScope('GROUPS')}>Menu groups</Chip>
            <Chip selected={scope === 'PRODUCTS'} onClick={() => setScope('PRODUCTS')}>Chosen items</Chip>
            <Chip selected={scope === 'ALL'} onClick={() => setScope('ALL')}>Whole menu</Chip>
          </div>
        </div>
        {scope === 'GROUPS' && (
          <div className="flex flex-wrap gap-2">
            {allGroups.map((g) => <Chip key={g} selected={groups.includes(g)} onClick={() => setGroups((x) => toggle(x, g))}>{g}</Chip>)}
          </div>
        )}
        {scope === 'PRODUCTS' && (
          <div>
            <Input placeholder="Search items" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="mt-2 max-h-48 overflow-y-auto rounded-lg ring-1 ring-slate-200">
              {shown.map((p) => (
                <label key={p.id} className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-sm last:border-0">
                  <input type="checkbox" className="accent-brand-600" checked={productIds.includes(p.id)} onChange={() => setProductIds((x) => toggle(x, p.id))} />
                  <span className="flex-1">{p.name}</span><span className="text-slate-500">{formatMoney(p.price)}</span>
                </label>
              ))}
            </div>
            <div className="mt-1 text-xs text-slate-500">{productIds.length} chosen</div>
          </div>
        )}
        {branches.length > 1 && (
          <Field label="Branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand-600" checked={active} onChange={(e) => setActive(e.target.checked)} /> Turned on
        </label>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- combos

function Combos() {
  const list = useCombos()
  const [editing, setEditing] = useState<Combo | 'new' | null>(null)
  const rows = list.data ?? []
  return (
    <>
      <div className="mb-3 flex justify-end"><Button onClick={() => setEditing('new')}><Plus className="size-4" /> New combo</Button></div>
      <Card>
        {list.isLoading ? <Spinner /> : list.error ? <div className="p-4"><ErrorBanner error={list.error} onRetry={() => list.refetch()} /></div>
          : rows.length === 0 ? <EmptyState title="No combos yet">For example: Buff Momo + Coke for Rs 300.</EmptyState> : (
            <Table head={<><Th>Combo</Th><Th>Dishes</Th><Th className="text-right">Combo price</Th><Th className="text-right">Separately</Th><Th>Ticket</Th><Th className="text-right" /></>}>
              {rows.map((c) => (
                <tr key={c.productId}>
                  <Td className="font-medium text-slate-900">{c.name}{!c.active && <div><Badge tone="slate">Off</Badge></div>}</Td>
                  <Td className="text-sm">{c.contents}</Td>
                  <Td className="text-right font-semibold tabular-nums">{formatMoney(c.price)}</Td>
                  <Td className="text-right tabular-nums text-slate-500">
                    {formatMoney(c.itemsValue)}
                    {c.itemsValue > c.price && <div className="text-xs text-emerald-700">saves {formatMoney(c.itemsValue - c.price)}</div>}
                  </Td>
                  <Td>{c.type === 'BEVERAGE' ? 'Bar (BOT)' : 'Kitchen (KOT)'}</Td>
                  <Td className="text-right"><Button variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil className="size-4" /></Button></Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
      <p className="mt-3 text-sm text-slate-500">
        A combo is sold as one line. Its ticket lists the dishes inside, and each dish's recipe comes off stock. To stop selling a combo, turn it off on the Products page.
      </p>
      {editing && <ComboModal initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function ComboModal({ initial, onClose }: { initial: Combo | null; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const products = useAllProducts()
  const combos = useCombos()
  const comboIds = new Set((combos.data ?? []).map((c) => c.productId))
  const [name, setName] = useState(initial?.name ?? '')
  const [price, setPrice] = useState(initial ? String(initial.price) : '')
  const [group, setGroup] = useState(initial?.group ?? 'Combos')
  const [type, setType] = useState(initial?.type ?? 'FOOD')
  const [lines, setLines] = useState<{ productId: number; name: string; price: number; quantity: number }[]>(
    initial?.items.map((i) => ({ productId: i.productId, name: i.name, price: i.price, quantity: i.quantity })) ?? [])
  const [search, setSearch] = useState('')
  const pick = (products.data ?? []).filter((p: Product) => p.isActive && !comboIds.has(p.id) && p.id !== initial?.productId
    && search.trim() && p.name.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 8)
  const value = lines.reduce((s, l) => s + l.price * l.quantity, 0)
  const save = useMutation({
    mutationFn: async () => {
      let id = initial?.productId
      const body = { name: name.trim(), productGroup: group.trim() || 'Combos', type, price: Number(price), isBilling: true, isReconcile: false, isProduced: false, isTaxable: true, averagePrepTime: '00:15:00' }
      if (id) {
        await api(`/products/update/${id}`, { method: 'PUT', body })
      } else {
        const created = await api<Record<string, unknown>>('/products', { method: 'POST', body })
        id = Number(created?.id)
      }
      return api(`/combos/${id}`, { method: 'PUT', body: { items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) } })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['combos'] }); qc.invalidateQueries({ queryKey: ['products'] })
      toast('Combo saved'); onClose()
    },
  })
  const bad = !name.trim() ? 'Enter the combo name' : !(Number(price) > 0) ? 'Enter the combo price'
    : lines.reduce((s, l) => s + l.quantity, 0) < 2 ? 'Add at least two dishes' : null
  return (
    <Modal open title={initial ? `Edit ${initial.name}` : 'New combo'} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!!bad} onClick={() => save.mutate()}>Save combo</Button>
    </>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Combo name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Momo Combo" /></Field>
          <Field label="Combo price (Rs)"><Input type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label="Menu group"><Input value={group} onChange={(e) => setGroup(e.target.value)} /></Field>
          <Field label="Ticket goes to">
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="FOOD">Kitchen (KOT)</option>
              <option value="BEVERAGE">Bar (BOT)</option>
            </Select>
          </Field>
        </div>
        <div>
          <div className="mb-1.5 text-sm font-medium text-slate-700">Dishes in the combo</div>
          {lines.length > 0 && (
            <div className="mb-2 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
              {lines.map((l, i) => (
                <div key={l.productId} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                  <span className="flex-1">{l.name} <span className="text-slate-400">{formatMoney(l.price)}</span></span>
                  <div className="w-20 shrink-0">
                    <Input type="number" min="1" max="50" className="text-right" aria-label={`Quantity of ${l.name}`} value={l.quantity}
                      onChange={(e) => setLines((ls) => ls.map((x, n) => (n === i ? { ...x, quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) } : x)))} />
                  </div>
                  <Button variant="ghost" className="px-2" aria-label={`Remove ${l.name}`} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}><X className="size-4" /></Button>
                </div>
              ))}
            </div>
          )}
          <Input placeholder="Search a dish to add" value={search} onChange={(e) => setSearch(e.target.value)} />
          {pick.length > 0 && (
            <div className="mt-1 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
              {pick.map((p) => (
                <button key={p.id} type="button" className="block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                  onClick={() => { setLines((ls) => ls.some((l) => l.productId === p.id) ? ls : [...ls, { productId: p.id, name: p.name, price: p.price, quantity: 1 }]); setSearch('') }}>
                  {p.name} <span className="text-slate-500">{formatMoney(p.price)}</span>
                </button>
              ))}
            </div>
          )}
          {lines.length > 0 && (
            <p className="mt-2 text-sm text-slate-600">
              Separately {formatMoney(value)}{Number(price) > 0 && value > Number(price) && <> · the guest saves <b className="text-emerald-700">{formatMoney(value - Number(price))}</b></>}
            </p>
          )}
        </div>
        {bad && (name || price || lines.length > 0) && <p className="text-sm text-red-700">{bad}</p>}
      </div>
    </Modal>
  )
}
