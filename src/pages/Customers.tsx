import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Gift, Pencil, Plus, Power, Star, Trash2 } from 'lucide-react'
import { describeRate, useLoyaltySettings } from '../lib/loyalty'
import { LoyaltySettingsModal } from '../components/LoyaltySettingsModal'
import { api } from '../lib/api'
import { normalizeCustomer, type CreditSummary, type Customer, type Page } from '../lib/types'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Pagination, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'

const PAGE_SIZE = 25

export default function Customers() {
  const loyalty = useLoyaltySettings()
  const [loyaltyOpen, setLoyaltyOpen] = useState(false)
  const qc = useQueryClient()
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Customer | null>(null)
  const [view, setView] = useState<'all' | 'owing'>('all')
  const credit = useQuery({
    queryKey: ['credit-summaries'],
    queryFn: () => api<CreditSummary[]>('/credit/customers'),
  })
  const creditById = useMemo(() => new Map((credit.data ?? []).map((c) => [c.customerId, c])), [credit.data])
  const owing = (credit.data ?? []).filter((c) => c.balance > 0.004)
  const totalOwed = owing.reduce((s, c) => s + c.balance, 0)
  const list = useQuery({
    queryKey: ['customers', page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await api<Page<Record<string, unknown>[]>>('/customers/all', { query: { page, pageSize: PAGE_SIZE, sortParameter: 'name', sort: 'ascending' } })
      return { ...res, data: (res.data ?? []).map(normalizeCustomer) }
    },
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['customers'] })
  const toggle = useMutation({
    mutationFn: (c: Customer) => api(`/customers/active-deactivate/${c.id}`),
    onSuccess: (_, c) => {
      refresh()
      toast(`${c.name} ${c.isActive ? 'deactivated' : 'activated'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (c: Customer) => api(`/customers/delete/${c.id}`),
    onSuccess: (_, c) => {
      refresh()
      setDeleting(null)
      toast(`${c.name} deleted`)
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const rows = list.data?.data ?? []
  const tabs = [
    { id: 'all' as const, label: 'All customers' },
    { id: 'owing' as const, label: `Owe money${owing.length ? ` (${owing.length})` : ''}` },
  ]

  return (
    <>
      <PageHeader
        title="Customers"
        description={
          loyalty.data?.enabled
            ? `Regular and credit customers. Loyalty: ${describeRate(loyalty.data)}.`
            : 'Regular and credit customers. Loyalty points are off.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setLoyaltyOpen(true)} disabled={!loyalty.data}>
              <Star className="size-4" /> Loyalty settings
            </Button>
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" /> Add customer
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <div className="inline-flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200" role="group" aria-label="Show">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setView(t.id)}
              aria-pressed={view === t.id}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === t.id ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {totalOwed > 0 && (
          <span className="text-sm text-slate-600">
            Total owed to you: <b className="text-red-700">{formatMoney(totalOwed)}</b>
          </span>
        )}
      </div>
      {view === 'owing' ? (
        <OwingList rows={owing} loading={credit.isLoading} error={credit.error} onRetry={() => credit.refetch()} />
      ) : (
      <Card>
        {list.isLoading ? (
          <Spinner />
        ) : list.error ? (
          <div className="p-4">
            <ErrorBanner error={list.error} onRetry={() => list.refetch()} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="No customers yet" />
        ) : (
          <>
            <Table
              head={
                <>
                  <Th>Name</Th>
                  <Th>Contact</Th>
                  <Th>PAN</Th>
                  <Th className="text-right">Loyalty points</Th>
                  <Th className="text-right">Owes</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </>
              }
            >
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60">
                  <Td className="font-medium text-slate-900">
                    {c.name}
                    {c.address && <div className="text-xs font-normal text-slate-500">{c.address}</div>}
                  </Td>
                  <Td>
                    {c.phone || (c.email ? '' : '—')}
                    {c.email && <div className={c.phone ? 'text-xs text-slate-500' : ''}>{c.email}</div>}
                  </Td>
                  <Td>{c.panNumber || '—'}</Td>
                  <Td className="text-right tabular-nums">
                    <Link to={`/customers/${c.id}/loyalty`} className="font-medium text-brand-700 hover:underline" title="Points history">
                      {Math.floor(c.loyaltyPoints + 1e-9).toLocaleString()}
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums">
                    <OwesCell summary={creditById.get(c.id)} customerId={c.id} />
                  </Td>
                  <Td>{c.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Link
                        to={`/customers/${c.id}/credit`}
                        className="inline-flex items-center rounded-lg px-2 py-2 text-slate-600 hover:bg-slate-100"
                        aria-label={`Credit history of ${c.name}`}
                        title="Credit history"
                      >
                        <BookOpen className="size-4" />
                      </Link>
                      <Link
                        to={`/customers/${c.id}/loyalty`}
                        className="inline-flex items-center rounded-lg px-2 py-2 text-slate-600 hover:bg-slate-100"
                        aria-label={`Loyalty points of ${c.name}`}
                        title="Loyalty points"
                      >
                        <Gift className="size-4" />
                      </Link>
                      <Button variant="ghost" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} title="Edit">
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" onClick={() => toggle.mutate(c)} aria-label={c.isActive ? `Deactivate ${c.name}` : `Activate ${c.name}`} title={c.isActive ? 'Deactivate' : 'Activate'}>
                        <Power className={`size-4 ${c.isActive ? 'text-emerald-600' : ''}`} />
                      </Button>
                      <Button variant="ghost" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`} title="Delete">
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </Table>
            <Pagination page={page} totalPages={list.data?.totalPage ?? 1} onChange={setPage} />
          </>
        )}
      </Card>
      )}
      {loyaltyOpen && loyalty.data && <LoyaltySettingsModal initial={loyalty.data} onClose={() => setLoyaltyOpen(false)} />}
      {editing && (
        <CustomerForm
          customer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            refresh()
            setEditing(null)
            toast(msg)
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete customer"
        message={<>Delete <strong>{deleting?.name}</strong>? Their past bills are kept.</>}
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

function OwesCell({ summary, customerId }: { summary?: CreditSummary; customerId: number }) {
  if (!summary || summary.creditBills === 0) return <span className="text-slate-400">—</span>
  const owes = summary.balance > 0.004
  return (
    <Link to={`/customers/${customerId}/credit`} className={`font-medium hover:underline ${owes ? 'text-red-700' : 'text-emerald-700'}`}>
      {owes ? formatMoney(summary.balance) : 'Settled'}
    </Link>
  )
}

/** Customers with an open credit balance, largest first. */
function OwingList({ rows, loading, error, onRetry }: { rows: CreditSummary[]; loading: boolean; error: unknown; onRetry: () => void }) {
  return (
    <Card>
      {loading ? (
        <Spinner />
      ) : error ? (
        <div className="p-4">
          <ErrorBanner error={error} onRetry={onRetry} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title="Nobody owes you money">Bills paid with “Credit” show up here until the customer pays them back.</EmptyState>
      ) : (
        <Table
          head={
            <>
              <Th>Customer</Th>
              <Th className="text-right">Credit bills</Th>
              <Th className="text-right">Billed on credit</Th>
              <Th className="text-right">Paid back</Th>
              <Th className="text-right">Owes</Th>
              <Th>Last bill</Th>
              <Th>Last payment</Th>
            </>
          }
        >
          {rows.map((c) => (
            <tr key={c.customerId} className="hover:bg-slate-50/60">
              <Td>
                <Link to={`/customers/${c.customerId}/credit`} className="font-medium text-brand-700 hover:underline">{c.name}</Link>
                {c.phone && <div className="text-xs text-slate-500">{c.phone}</div>}
              </Td>
              <Td className="text-right tabular-nums">{c.creditBills}</Td>
              <Td className="text-right tabular-nums">{formatMoney(c.totalCredit)}</Td>
              <Td className="text-right tabular-nums text-emerald-700">{formatMoney(c.totalPaid)}</Td>
              <Td className="text-right font-semibold text-red-700 tabular-nums">{formatMoney(c.balance)}</Td>
              <Td className="whitespace-nowrap">{formatUtcDateTime(c.lastBillAt)}</Td>
              <Td className="whitespace-nowrap">{c.lastPaymentAt ? formatUtcDateTime(c.lastPaymentAt) : <span className="text-slate-400">Never</span>}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  )
}

function CustomerForm({ customer, onClose, onSaved }: { customer: Customer | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [f, setF] = useState({
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    email: customer?.email ?? '',
    address: customer?.address ?? '',
    panNumber: customer?.panNumber ?? '',
  })
  const [touched, setTouched] = useState(false)
  const emailBad = f.email.trim() !== '' && !/^\S+@\S+\.\S+$/.test(f.email.trim())
  const save = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]))
      return customer ? api(`/customers/update/${customer.id}`, { method: 'PUT', body }) : api('/customers/create', { method: 'POST', body })
    },
    onSuccess: () => onSaved(customer ? 'Customer updated' : `${f.name} added`),
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Modal
      open
      title={customer ? `Edit ${customer.name}` : 'Add customer'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onClick={() => {
              setTouched(true)
              if (f.name.trim() && !emailBad) save.mutate()
            }}
          >
            {customer ? 'Save changes' : 'Add customer'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Name" error={touched && !f.name.trim() ? 'Name is required' : undefined}>
          <Input value={f.name} onChange={set('name')} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Phone">
            <Input type="tel" value={f.phone} onChange={set('phone')} />
          </Field>
          <Field label="PAN number" hint="Printed on their bills">
            <Input value={f.panNumber} onChange={set('panNumber')} />
          </Field>
        </div>
        <Field label="Email" error={touched && emailBad ? 'Enter a valid email' : undefined}>
          <Input type="email" value={f.email} onChange={set('email')} />
        </Field>
        <Field label="Address">
          <Input value={f.address} onChange={set('address')} />
        </Field>
      </div>
    </Modal>
  )
}
