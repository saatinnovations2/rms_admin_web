import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, CheckCheck, Plus, Printer, RefreshCw, Settings } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Badge, Button, Card, Chip, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { fmtDate, todayNpt } from '../lib/payroll'
import type { SubInvoice } from '../lib/subscription'
import { InvoicePrint } from '../pages/Subscription'
import type { Plan, RestaurantSummary } from './types'

interface InvoiceList { invoices: SubInvoice[]; due: number; overdue: number; dueCount: number; overdueCount: number }
interface BillingSettings { graceDays: number; reminderDays: number; paymentInstructions: string | null }
type Filter = 'DUE' | 'OVERDUE' | 'PAID' | 'VOID' | 'ALL'

function useInvoices(organizationId: number | null, status: Filter) {
  return useQuery({
    queryKey: ['platform', 'invoices', organizationId, status],
    queryFn: () => api<InvoiceList>('/platform/billing/invoices', { query: { organizationId: organizationId ?? '', status } }),
  })
}
function useSettings() {
  return useQuery({ queryKey: ['platform', 'billing-settings'], queryFn: () => api<BillingSettings>('/platform/billing/settings') })
}

/** All invoices to restaurants: who owes what, record payments, billing settings. */
export default function PlatformBilling() {
  const qc = useQueryClient()
  const toast = useToast()
  const [filter, setFilter] = useState<Filter>('DUE')
  const [modal, setModal] = useState<'new' | 'settings' | null>(null)
  const q = useInvoices(null, filter)
  const settings = useSettings()
  const renewals = useMutation({
    mutationFn: () => api<{ made: number }>('/platform/billing/renewals', { method: 'POST' }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['platform'] }); toast(r.made ? `${r.made} renewal invoice${r.made === 1 ? '' : 's'} made` : 'No renewal invoices needed right now') },
  })
  return (
    <>
      <PageHeader
        title="Billing"
        description={settings.data ? `Renewal invoices are made ${settings.data.reminderDays} days before a plan ends. After it ends, restaurants keep full use for ${settings.data.graceDays} days, then become view only until paid.` : 'Invoices to restaurants for their plans.'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setModal('settings')}><Settings className="size-4" /> Settings</Button>
            <Button variant="secondary" loading={renewals.isPending} onClick={() => renewals.mutate()}><RefreshCw className="size-4" /> Make renewal invoices now</Button>
            <Button onClick={() => setModal('new')}><Plus className="size-4" /> New invoice</Button>
          </div>
        }
      />
      {q.data && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Unpaid" value={formatMoney(q.data.due)} sub={`${q.data.dueCount} invoice${q.data.dueCount === 1 ? '' : 's'}`} />
          <Stat label="Overdue" value={formatMoney(q.data.overdue)} sub={`${q.data.overdueCount} invoice${q.data.overdueCount === 1 ? '' : 's'}`} red={q.data.overdueCount > 0} />
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        {(['DUE', 'OVERDUE', 'PAID', 'VOID', 'ALL'] as Filter[]).map((f) => (
          <Chip key={f} selected={filter === f} onClick={() => setFilter(f)}>
            {{ DUE: 'Unpaid', OVERDUE: 'Overdue', PAID: 'Paid', VOID: 'Cancelled', ALL: 'All' }[f]}
          </Chip>
        ))}
      </div>
      <InvoiceTable q={q} showRestaurant />
      {modal === 'new' && <NewInvoice onClose={() => setModal(null)} />}
      {modal === 'settings' && settings.data && <SettingsModal current={settings.data} onClose={() => setModal(null)} />}
    </>
  )
}

/** Invoices of one restaurant, on its page in the console. */
export function RestaurantInvoices({ restaurantId, restaurantName, address }: { restaurantId: number; restaurantName: string; address: string | null }) {
  const q = useInvoices(restaurantId, 'ALL')
  const [creating, setCreating] = useState(false)
  return (
    <>
      <div className="mt-8 mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-500 uppercase">Invoices</h2>
        <Button variant="secondary" onClick={() => setCreating(true)}><Plus className="size-4" /> New invoice</Button>
      </div>
      <InvoiceTable q={q} billedTo={{ name: restaurantName, address }} />
      {creating && <NewInvoice restaurantId={restaurantId} onClose={() => setCreating(false)} />}
    </>
  )
}

function InvoiceTable({ q, showRestaurant, billedTo }: {
  q: ReturnType<typeof useInvoices>; showRestaurant?: boolean; billedTo?: { name: string; address: string | null }
}) {
  const qc = useQueryClient()
  const toast = useToast()
  const settings = useSettings()
  const [paying, setPaying] = useState<SubInvoice | null>(null)
  const [printing, setPrinting] = useState<SubInvoice | null>(null)
  const cancel = useMutation({
    mutationFn: (i: SubInvoice) => api(`/platform/billing/invoices/${i.id}/void`, { method: 'POST', body: {} }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['platform'] }); toast('Invoice cancelled') },
  })
  if (printing) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 p-6 print:static print:p-0">
        <InvoicePrint inv={printing} billedTo={billedTo ?? { name: printing.restaurant, address: null }}
          instructions={settings.data?.paymentInstructions ?? null} onBack={() => setPrinting(null)} />
      </div>
    )
  }
  return (
    <>
      {cancel.error && <ErrorBanner error={cancel.error} />}
      <Card>
        {q.isLoading ? <Spinner /> : q.error ? <div className="p-4"><ErrorBanner error={q.error} onRetry={() => q.refetch()} /></div>
          : (q.data?.invoices ?? []).length === 0 ? <EmptyState title="No invoices" /> : (
            <Table head={<>
              <Th>Invoice</Th>{showRestaurant && <Th>Restaurant</Th>}<Th>Plan</Th><Th className="text-right">Total</Th><Th>Due</Th><Th>Status</Th><Th />
            </>}>
              {(q.data?.invoices ?? []).map((i) => (
                <tr key={i.id}>
                  <Td>
                    <div className="font-medium text-slate-900">{i.number}</div>
                    <div className="text-xs text-slate-500">{fmtDate(i.issuedOn)}{i.automatic ? ' · automatic' : i.createdBy ? ` · ${i.createdBy}` : ''}</div>
                  </Td>
                  {showRestaurant && <Td><Link to={`/platform/restaurants/${i.organizationId}`} className="font-medium text-brand-700 hover:underline">{i.restaurant}</Link></Td>}
                  <Td>{i.planName} · {i.days} days</Td>
                  <Td className="text-right tabular-nums">
                    {formatMoney(i.total)}
                    {i.discount > 0 && <div className="text-xs text-slate-500">{formatMoney(i.discount)} off</div>}
                  </Td>
                  <Td>{fmtDate(i.dueDate)}</Td>
                  <Td>
                    {i.status === 'PAID' ? (
                      <>
                        <Badge tone="green">Paid</Badge>
                        <div className="mt-0.5 text-xs text-slate-500">{fmtDate(i.paidOn)} · {i.paymentMethod}{i.reference ? ` · ${i.reference}` : ''}</div>
                      </>
                    ) : i.status === 'VOID' ? (
                      <><Badge tone="slate">Cancelled</Badge>{i.voidReason && <div className="mt-0.5 text-xs text-slate-500">{i.voidReason}</div>}</>
                    ) : <Badge tone={i.overdue ? 'red' : 'amber'}>{i.overdue ? 'Overdue' : 'Unpaid'}</Badge>}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    {i.status === 'DUE' && (
                      <>
                        <Button className="mr-1" onClick={() => setPaying(i)}><CheckCheck className="size-4" /> Record payment</Button>
                        <Button variant="ghost" className="px-2" aria-label={`Cancel ${i.number}`} onClick={() => cancel.mutate(i)}><Ban className="size-4 text-red-600" /></Button>
                      </>
                    )}
                    <Button variant="ghost" className="px-2" aria-label={`Print ${i.number}`} onClick={() => setPrinting(i)}><Printer className="size-4" /></Button>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
      {paying && <PayModal inv={paying} onClose={() => setPaying(null)} />}
    </>
  )
}

function PayModal({ inv, onClose }: { inv: SubInvoice; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [paidOn, setPaidOn] = useState(todayNpt)
  const [method, setMethod] = useState('Bank transfer')
  const [reference, setReference] = useState('')
  const save = useMutation({
    mutationFn: () => api<SubInvoice>(`/platform/billing/invoices/${inv.id}/pay`, { method: 'POST', body: { paidOn, method, reference } }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['platform'] })
      toast(`${r.restaurant}: paid. Plan now runs to ${r.periodEnd ? new Date(r.periodEnd + 'Z').toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '—'}`)
      onClose()
    },
  })
  return (
    <Modal open title={`Record payment · ${inv.number}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Paid {formatMoney(inv.total)}</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="text-sm text-slate-600">
          {inv.restaurant} · {inv.planName}, {inv.days} days. The plan is extended straight away: from the current end date if it is still running,
          otherwise from today.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid on"><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>
          <Field label="Paid by">
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {['Bank transfer', 'Fonepay', 'eSewa', 'Khalti', 'Cash', 'Cheque'].map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Reference (optional)" hint="Transaction ID or cheque number"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

function NewInvoice({ restaurantId, onClose }: { restaurantId?: number; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const restaurants = useQuery({ queryKey: ['platform', 'restaurants'], queryFn: () => api<RestaurantSummary[]>('/platform/restaurants'), enabled: restaurantId == null })
  const plans = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api<Plan[]>('/platform/plans') })
  const [orgId, setOrgId] = useState(restaurantId ? String(restaurantId) : '')
  const [planId, setPlanId] = useState('')
  const [days, setDays] = useState('')
  const [discount, setDiscount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [note, setNote] = useState('')
  const org = (restaurants.data ?? []).find((r) => String(r.id) === orgId)
  const plan = (plans.data ?? []).find((p) => String(p.id) === planId)
  const d = days ? Number(days) : plan?.durationInDays ?? 0
  const amount = plan ? (plan.durationInDays > 0 && d !== plan.durationInDays ? (plan.price * d) / plan.durationInDays : plan.price) : 0
  const save = useMutation({
    mutationFn: () => api<SubInvoice>('/platform/billing/invoices', {
      method: 'POST',
      body: { organizationId: Number(orgId), planId: Number(planId), days: days ? Number(days) : null, discount: Number(discount || 0), dueDate: dueDate || null, note },
    }),
    onSuccess: (i) => { qc.invalidateQueries({ queryKey: ['platform'] }); toast(`Invoice ${i.number} made for ${i.restaurant}`); onClose() },
  })
  return (
    <Modal open title="New invoice" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!orgId || !planId} onClick={() => save.mutate()}>Make invoice · {formatMoney(Math.max(0, amount - Number(discount || 0)))}</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        {restaurantId == null && (
          <Field label="Restaurant">
            <Select value={orgId} onChange={(e) => { setOrgId(e.target.value); const r = (restaurants.data ?? []).find((x) => String(x.id) === e.target.value); if (r?.planId) setPlanId(String(r.planId)) }}>
              <option value="">Choose…</option>
              {(restaurants.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Plan">
            <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">Choose…</option>
              {(plans.data ?? []).filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} · {formatMoney(p.price)} / {p.durationInDays} days</option>)}
            </Select>
          </Field>
          <Field label="Days" hint="Empty = the plan's length"><Input type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} placeholder={plan ? String(plan.durationInDays) : ''} /></Field>
          <Field label="Discount (Rs)"><Input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" /></Field>
          <Field label="Due date" hint="Empty = when the current plan ends"><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
        </div>
        <Field label="Note (optional, printed on the invoice)"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {org && <p className="text-xs text-slate-500">{org.name}: plan ends {org.subscriptionEnd ? new Date(org.subscriptionEnd + 'Z').toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '—'}.</p>}
      </div>
    </Modal>
  )
}

function SettingsModal({ current, onClose }: { current: BillingSettings; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [grace, setGrace] = useState(String(current.graceDays))
  const [reminder, setReminder] = useState(String(current.reminderDays))
  const [instructions, setInstructions] = useState(current.paymentInstructions ?? '')
  const save = useMutation({
    mutationFn: () => api('/platform/billing/settings', { method: 'PUT', body: { graceDays: Number(grace), reminderDays: Number(reminder), paymentInstructions: instructions } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['platform', 'billing-settings'] }); toast('Billing settings saved'); onClose() },
  })
  return (
    <Modal open title="Billing settings" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Remind before end (days)" hint="Renewal invoice made, banner shown"><Input type="number" min={0} max={60} value={reminder} onChange={(e) => setReminder(e.target.value)} /></Field>
          <Field label="Grace days after end" hint="Full use, then view only"><Input type="number" min={0} max={60} value={grace} onChange={(e) => setGrace(e.target.value)} /></Field>
        </div>
        <Field label="How restaurants pay you" hint="Shown on invoices and the restaurant's Subscription page">
          <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4}
            className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            placeholder={'Bank: …, Account: …, Name: Saat Innovations\nFonepay QR / eSewa ID: …\nCall 98…'} />
        </Field>
      </div>
    </Modal>
  )
}

function Stat({ label, value, sub, red }: { label: string; value: string; sub?: string; red?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${red ? 'text-red-700' : 'text-slate-900'}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}
