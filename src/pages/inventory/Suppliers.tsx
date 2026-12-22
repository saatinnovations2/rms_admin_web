import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power } from 'lucide-react'
import { api } from '../../lib/api'
import { useSuppliers, type Supplier } from '../../lib/inventory'
import { formatMoney } from '../../lib/format'
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../../components/ui'
import { useToast } from '../../components/toast'

export default function Suppliers() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const list = useSuppliers()
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const toggle = useMutation({
    mutationFn: (s: Supplier) => api(`/inventory/suppliers/${s.id}/active`, { method: 'POST' }),
    onSuccess: (_, s) => { qc.invalidateQueries({ queryKey: ['inv-suppliers'] }); toast(`${s.name} ${s.active ? 'deactivated' : 'activated'}`) },
  })
  const rows = list.data ?? []
  const owed = rows.reduce((s, r) => s + Math.max(r.owed, 0), 0)
  return (
    <>
      <PageHeader title="Suppliers" description="Who you buy from, and what you still owe each of them."
        actions={<Button onClick={() => setEditing('new')}><Plus className="size-4" /> Add supplier</Button>} />
      {owed > 0.004 && <p className="mb-4 text-sm text-slate-600">You owe suppliers <b className="text-red-700">{formatMoney(owed)}</b> in total.</p>}
      <Card>
        {list.isLoading ? <Spinner /> : list.error ? (
          <div className="p-4"><ErrorBanner error={list.error} onRetry={() => list.refetch()} /></div>
        ) : rows.length === 0 ? <EmptyState title="No suppliers yet" /> : (
          <Table head={<><Th>Supplier</Th><Th>Contact</Th><Th className="text-right">Purchases</Th><Th>Last purchase</Th><Th className="text-right">You owe</Th><Th className="text-right" /></>}>
            {rows.map((s) => (
              <tr key={s.id} className={`cursor-pointer hover:bg-slate-50/60 ${s.active ? '' : 'opacity-60'}`} onClick={() => navigate(`/inventory/suppliers/${s.id}`)}>
                <Td>
                  <span className="font-medium text-slate-900">{s.name}</span> {!s.active && <Badge tone="slate">Inactive</Badge>}
                  {s.panNumber && <div className="text-xs text-slate-500">PAN {s.panNumber}</div>}
                </Td>
                <Td className="text-sm">{s.phone || '—'}{s.address && <div className="text-xs text-slate-500">{s.address}</div>}</Td>
                <Td className="text-right tabular-nums">{s.purchases}</Td>
                <Td>{s.lastPurchase ?? '—'}</Td>
                <Td className={`text-right font-medium tabular-nums ${s.owed > 0.004 ? 'text-red-700' : s.owed < -0.004 ? 'text-emerald-700' : 'text-slate-400'}`}>
                  {s.owed > 0.004 ? formatMoney(s.owed) : s.owed < -0.004 ? `${formatMoney(-s.owed)} advance` : 'Nothing'}
                </Td>
                <Td className="text-right" >
                  <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" className="px-2" title="Edit" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil className="size-4" /></Button>
                    <Button variant="ghost" className="px-2" title={s.active ? 'Deactivate' : 'Activate'} aria-label={s.active ? `Deactivate ${s.name}` : `Activate ${s.name}`} onClick={() => toggle.mutate(s)}>
                      <Power className={`size-4 ${s.active ? 'text-emerald-600' : ''}`} />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {editing && <SupplierForm supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
        onSaved={(s) => { setEditing(null); toast(editing === 'new' ? `${s.name} added` : `${s.name} saved`) }} />}
    </>
  )
}

export function SupplierForm({ supplier, onClose, onSaved }: { supplier: Supplier | null; onClose: () => void; onSaved: (s: Supplier) => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ name: supplier?.name ?? '', phone: supplier?.phone ?? '', address: supplier?.address ?? '', panNumber: supplier?.panNumber ?? '' })
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]))
      return supplier ? api<Supplier>(`/inventory/suppliers/${supplier.id}`, { method: 'PUT', body }) : api<Supplier>('/inventory/suppliers', { method: 'POST', body })
    },
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ['inv-suppliers'] }); onSaved(s) },
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Modal open title={supplier ? `Edit ${supplier.name}` : 'Add supplier'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={save.isPending} onClick={() => { setTouched(true); if (f.name.trim()) save.mutate() }}>{supplier ? 'Save' : 'Add supplier'}</Button></>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Name" error={touched && !f.name.trim() ? 'Enter a name' : undefined}>
          <Input value={f.name} onChange={set('name')} autoFocus placeholder="e.g. Kalimati Vegetable Suppliers" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Phone"><Input type="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="PAN / VAT no."><Input value={f.panNumber} onChange={set('panNumber')} /></Field>
        </div>
        <Field label="Address"><Input value={f.address} onChange={set('address')} /></Field>
      </div>
    </Modal>
  )
}
