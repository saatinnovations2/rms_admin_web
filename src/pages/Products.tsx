import { useEffect, useRef, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power, Search, Trash2, Upload } from 'lucide-react'
import { api } from '../lib/api'
import { normalizeProduct, PRODUCT_TYPES, type Page, type Product, type ProductInput, type ProductType } from '../lib/types'
import { formatMoney } from '../lib/format'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/ui'
import { useToast } from '../components/toast'

const PAGE_SIZE = 20

export default function Products() {
  const qc = useQueryClient()
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null)

  // Debounce the search box
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const list = useQuery({
    queryKey: ['products', page, query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = query
        ? await api<Page<Record<string, unknown>[]>>(`/products/search/${encodeURIComponent(query)}`)
        : await api<Page<Record<string, unknown>[]>>('/products', {
            query: { page, pageSize: PAGE_SIZE, sortParameter: 'name', sort: 'ascending' },
          })
      return { ...res, data: (res.data ?? []).map(normalizeProduct) }
    },
  })

  const refresh = () => qc.invalidateQueries({ queryKey: ['products'] })

  const toggle = useMutation({
    mutationFn: (p: Product) => api(`/products/activate-deactivate/${p.id}`),
    onSuccess: (_, p) => {
      refresh()
      toast(`${p.name} ${p.isActive ? 'deactivated' : 'activated'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (p: Product) => api(`/products/delete/${p.id}`),
    onSuccess: (_, p) => {
      refresh()
      setDeleting(null)
      toast(`${p.name} deleted`)
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      return api<Record<string, unknown>>('/products/upload/all', { method: 'POST', body: fd })
    },
    onSuccess: (res, file) => {
      refresh()
      setUploadResult({
        fileName: file.name,
        failed: null,
        total: Number(res?.totalRecords ?? 0),
        added: Number(res?.successRecords ?? 0),
        skipped: Number(res?.skippedExisting ?? 0),
        errors: Array.isArray(res?.errors) ? (res.errors as string[]) : [],
      })
    },
    onError: (e, file) => setUploadResult({ fileName: file.name, failed: e.message, total: 0, added: 0, skipped: 0, errors: [] }),
  })

  const products = list.data?.data ?? []

  return (
    <>
      <PageHeader
        title="Products"
        description="Menu items available at your branches."
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) upload.mutate(f)
                e.target.value = ''
              }}
            />
            <Button
              variant="secondary"
              loading={upload.isPending}
              onClick={() => fileRef.current?.click()}
              title="Columns: name, group, type, price, billing, reconcile, produced, taxable, prep time"
            >
              <Upload className="size-4" /> Import Excel
            </Button>
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" /> Add product
            </Button>
          </>
        }
      />

      {upload.isPending && (
        <div className="mb-4 rounded-lg bg-white px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200">Uploading and checking the file…</div>
      )}
      {uploadResult && <UploadResultModal result={uploadResult} onClose={() => setUploadResult(null)} />}

      <Card>
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Search by name, group or price" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>
        {list.isLoading ? (
          <Spinner />
        ) : list.error ? (
          <div className="p-4">
            <ErrorBanner error={list.error} onRetry={() => list.refetch()} />
          </div>
        ) : products.length === 0 ? (
          <EmptyState title={query ? 'No products match your search' : 'No products yet'}>
            {!query && 'Add your first product or import a list from Excel.'}
          </EmptyState>
        ) : (
          <>
            <Table
              head={
                <>
                  <Th>Name</Th>
                  <Th>Group</Th>
                  <Th>Type</Th>
                  <Th className="text-right">Price</Th>
                  <Th>Flags</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </>
              }
            >
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <Td className="font-medium text-slate-900">{p.name}</Td>
                  <Td>{p.productGroup || '—'}</Td>
                  <Td>
                    <Badge tone={p.type === 'FOOD' ? 'amber' : p.type === 'BEVERAGE' ? 'blue' : 'slate'}>{p.type}</Badge>
                  </Td>
                  <Td className="text-right tabular-nums">{formatMoney(p.price)}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {p.isBilling && <Badge>Billing</Badge>}
                      {p.isTaxable && <Badge>Taxable</Badge>}
                      {p.isReconcile && <Badge>Reconcile</Badge>}
                      {p.isProduced && <Badge>Produced</Badge>}
                    </div>
                  </Td>
                  <Td>{p.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} title="Edit">
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => toggle.mutate(p)}
                        aria-label={p.isActive ? `Deactivate ${p.name}` : `Activate ${p.name}`}
                        title={p.isActive ? 'Deactivate' : 'Activate'}
                      >
                        <Power className={`size-4 ${p.isActive ? 'text-emerald-600' : ''}`} />
                      </Button>
                      <Button variant="ghost" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`} title="Delete">
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </Table>
            {!query && <Pagination page={page} totalPages={list.data?.totalPage ?? 1} onChange={setPage} />}
          </>
        )}
      </Card>

      {editing && (
        <ProductForm
          product={editing === 'new' ? null : editing}
          groups={[...new Set(products.map((p) => p.productGroup).filter(Boolean))]}
          onClose={() => setEditing(null)}
          onSaved={(name, isNew) => {
            refresh()
            setEditing(null)
            toast(`${name} ${isNew ? 'added' : 'updated'}`)
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete product"
        message={
          <>
            Delete <strong>{deleting?.name}</strong>? It will no longer appear on the POS. Past bills are not affected.
          </>
        }
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

function ProductForm({
  product,
  groups,
  onClose,
  onSaved,
}: {
  product: Product | null
  groups: string[]
  onClose: () => void
  onSaved: (name: string, isNew: boolean) => void
}) {
  const [form, setForm] = useState<ProductInput>(
    product
      ? {
          name: product.name,
          productGroup: product.productGroup,
          type: product.type,
          price: product.price,
          isBilling: product.isBilling,
          isReconcile: product.isReconcile,
          isProduced: product.isProduced,
          isTaxable: product.isTaxable,
                    averagePrepTime: product.averagePrepTime ? String(prepToMinutes(product.averagePrepTime)) : '',
        }
      : {
          name: '',
          productGroup: '',
          type: 'FOOD',
          price: 0,
          isBilling: true,
          isReconcile: false,
          isProduced: false,
          isTaxable: true,
          averagePrepTime: '',
        },
  )
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: () =>
      product
                ? api(`/products/update/${product.id}`, { method: 'PUT', body: { ...form, averagePrepTime: minutesToPrep(form.averagePrepTime) } })
        : api('/products', { method: 'POST', body: { ...form, averagePrepTime: minutesToPrep(form.averagePrepTime) } }),
    onSuccess: () => onSaved(form.name, !product),
  })

  const nameError = touched && !form.name.trim() ? 'Name is required' : undefined
  const priceError = touched && (!(form.price >= 0) || Number.isNaN(form.price)) ? 'Enter a valid price' : undefined
  const submit = () => {
    setTouched(true)
    if (!form.name.trim() || !(form.price >= 0)) return
    save.mutate()
  }

  return (
    <Modal
      open
      wide
      title={product ? `Edit ${product.name}` : 'Add product'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={submit}>
            {product ? 'Save changes' : 'Add product'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={nameError}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Group" hint="e.g. Momo, Drinks, Starters">
            <Input list="product-groups" value={form.productGroup} onChange={(e) => setForm({ ...form, productGroup: e.target.value })} />
            <datalist id="product-groups">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
          <Field label="Type">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ProductType })}>
              {PRODUCT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Price (Rs.)" error={priceError}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={Number.isNaN(form.price) ? '' : form.price}
              onChange={(e) => setForm({ ...form, price: e.target.valueAsNumber })}
            />
          </Field>
          <Field label="Prep time (minutes)" hint="Used to flag late orders on the kitchen display">
            <Input
              type="number"
              min={0}
              step="0.5"
              value={form.averagePrepTime}
              onChange={(e) => setForm({ ...form, averagePrepTime: e.target.value })}
              placeholder="e.g. 10"
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-4">
          <Checkbox label="Billing" checked={form.isBilling} onChange={(v) => setForm({ ...form, isBilling: v })} />
          <Checkbox label="Taxable" checked={form.isTaxable} onChange={(v) => setForm({ ...form, isTaxable: v })} />
          <Checkbox label="Reconcile" checked={form.isReconcile} onChange={(v) => setForm({ ...form, isReconcile: v })} />
          <Checkbox label="Produced" checked={form.isProduced} onChange={(v) => setForm({ ...form, isProduced: v })} />
        </div>
      </div>
    </Modal>
  )
}

/** "00:12:30" -> 12.5 ; plain numbers are treated as minutes already. */
function prepToMinutes(v: string): number {
  const parts = v.split(':').map(Number)
  if (parts.some(Number.isNaN)) return 0
  if (parts.length === 3) return Math.round((parts[0] * 60 + parts[1] + parts[2] / 60) * 10) / 10
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return parts[0]
}

/** 12.5 -> "00:12:30" (the format the kitchen timing code expects). */
function minutesToPrep(v: string): string {
  const total = Math.max(0, Math.round(Number(v || 0) * 60))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
}

interface UploadResult {
  fileName: string
  /** Set when the whole upload was refused (bad file, server error). */
  failed: string | null
  total: number
  added: number
  skipped: number
  errors: string[]
}

/** What happened to an Excel upload: completed, completed with problems, or failed. */
function UploadResultModal({ result, onClose }: { result: UploadResult; onClose: () => void }) {
  const status = result.failed
    ? { label: 'Upload failed', tone: 'red' as const, text: result.failed }
    : result.errors.length > 0
      ? { label: result.added > 0 ? 'Completed with problems' : 'Nothing added', tone: 'amber' as const,
          text: 'Fix the rows below in the file and upload it again. Rows already added are skipped next time.' }
      : result.added === 0 && result.skipped > 0
        ? { label: 'Nothing new', tone: 'slate' as const, text: 'Every product in this file already exists.' }
        : result.added === 0
          ? { label: 'Nothing added', tone: 'amber' as const, text: 'The file has no product rows under the header row.' }
          : { label: 'Completed', tone: 'green' as const, text: 'The products are on your menu now.' }
  return (
    <Modal open title={`Upload: ${result.fileName}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-4">
        <div className="flex flex-col items-start gap-1.5">
          <Badge tone={status.tone}>{status.label}</Badge>
          <span className="text-sm text-slate-600">{status.text}</span>
        </div>
        {!result.failed && (
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['Rows read', result.total],
              ['Added', result.added],
              ['Already existed', result.skipped],
              ['Errors', result.errors.length],
            ].map(([label, n]) => (
              <div key={label as string} className="rounded-lg bg-slate-50 px-2 py-3 ring-1 ring-slate-200">
                <div className={`text-xl font-semibold tabular-nums ${label === 'Errors' && Number(n) > 0 ? 'text-red-700' : label === 'Added' && Number(n) > 0 ? 'text-emerald-700' : 'text-slate-900'}`}>{n}</div>
                <div className="text-xs text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        )}
        {result.errors.length > 0 && (
          <div>
            <div className="mb-1.5 text-sm font-medium text-slate-700">Rows not added</div>
            <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
              {result.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
