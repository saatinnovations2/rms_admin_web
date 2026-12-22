import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { UNITS, type InvItem } from '../lib/inventory'
import { Button, Chip, ErrorBanner, Field, Input, Modal, Select } from './ui'
import type { Branch } from '../lib/types'

/** Branch buttons, shown only when the restaurant has more than one branch. */
export function BranchTabs({ branches, value, onChange }: { branches: Branch[]; value: number | null; onChange: (id: number) => void }) {
  if (branches.length < 2) return null
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Branch">
      {branches.map((b) => (
        <Chip key={b.id} selected={b.id === value} onClick={() => onChange(b.id)}>
          {b.name}
        </Chip>
      ))}
    </div>
  )
}

/** Item dropdown grouped into raw materials and prepared items. */
export function ItemSelect({
  items, value, onChange, kinds = ['RAW', 'PREPARED'], placeholder = 'Choose an item', label, exclude = [],
}: {
  items: InvItem[]; value: number | ''; onChange: (id: number | '') => void; kinds?: ('RAW' | 'PREPARED')[]
  placeholder?: string; label: string; exclude?: number[]
}) {
  const usable = items.filter((i) => (i.active || i.id === value) && kinds.includes(i.kind) && (!exclude.includes(i.id) || i.id === value))
  const group = (k: 'RAW' | 'PREPARED') => usable.filter((i) => i.kind === k)
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')} aria-label={label}>
      <option value="">{placeholder}</option>
      {kinds.includes('RAW') && group('RAW').length > 0 && (
        <optgroup label="Raw materials">
          {group('RAW').map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
        </optgroup>
      )}
      {kinds.includes('PREPARED') && group('PREPARED').length > 0 && (
        <optgroup label="Prepared items">
          {group('PREPARED').map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
        </optgroup>
      )}
    </Select>
  )
}

export function ItemForm({ item, onClose, onSaved }: { item: InvItem | null; onClose: () => void; onSaved: (i: InvItem) => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    name: item?.name ?? '',
    unit: item?.unit ?? 'kg',
    kind: item?.kind ?? ('RAW' as 'RAW' | 'PREPARED'),
    category: item?.category ?? '',
    reorderLevel: item?.reorderLevel != null ? String(item.reorderLevel) : '',
  })
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: f.name.trim(), unit: f.unit, kind: f.kind, category: f.category.trim() || null,
        reorderLevel: f.reorderLevel === '' ? null : Number(f.reorderLevel), batchYield: item?.batchYield ?? null,
      }
      return item ? api<InvItem>(`/inventory/items/${item.id}`, { method: 'PUT', body }) : api<InvItem>('/inventory/items', { method: 'POST', body })
    },
    onSuccess: (i) => {
      qc.invalidateQueries({ queryKey: ['inv-items'] })
      qc.invalidateQueries({ queryKey: ['inv-stock'] })
      onSaved(i)
    },
  })
  return (
    <Modal
      open
      title={item ? `Edit ${item.name}` : 'New stock item'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={() => { setTouched(true); if (f.name.trim()) save.mutate() }}>
            {item ? 'Save' : 'Add item'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div role="group" aria-label="Type">
          <div className="mb-1.5 text-sm font-medium text-slate-700">Type</div>
          <div className="flex flex-wrap gap-2">
            <Chip selected={f.kind === 'RAW'} onClick={() => setF({ ...f, kind: 'RAW' })}>Raw material (bought)</Chip>
            <Chip selected={f.kind === 'PREPARED'} onClick={() => setF({ ...f, kind: 'PREPARED' })}>Prepared in kitchen</Chip>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {f.kind === 'RAW' ? 'Bought from suppliers: rice, chicken, oil, gas…' : 'Made in batches from raw materials: momo filling, gravy, dough…'}
          </p>
        </div>
        <Field label="Name" error={touched && !f.name.trim() ? 'Enter a name' : undefined}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus placeholder={f.kind === 'RAW' ? 'e.g. Chicken (boneless)' : 'e.g. Chicken momo filling'} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Unit" hint="Stock and recipes use this unit">
            <Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </Field>
          <Field label="Low stock at" hint={`Warn at or below this (${f.unit})`}>
            <Input type="number" min="0" step="any" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} />
          </Field>
        </div>
        <Field label="Category (optional)">
          <Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="e.g. Meat, Vegetables, Dairy, Gas" />
        </Field>
        {f.kind === 'PREPARED' && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            After saving, set up its batch recipe under <b>Recipes → Prepared items</b>.
          </p>
        )}
      </div>
    </Modal>
  )
}
