import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Printer } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, EmptyState, ErrorBanner, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useMySubscription, type MyStatus, type SubInvoice } from '../lib/subscription'
import { fmtDate } from '../lib/payroll'
import { useOrganization } from './Dashboard'

const STATE: Record<MyStatus['state'], { label: string; tone: 'green' | 'amber' | 'red' | 'slate' }> = {
  ACTIVE: { label: 'Active', tone: 'green' },
  EXPIRING: { label: 'Ending soon', tone: 'amber' },
  GRACE: { label: 'Ended · grace days', tone: 'red' },
  READ_ONLY: { label: 'Ended · view only', tone: 'red' },
  NO_PLAN: { label: 'No plan', tone: 'slate' },
}
const utcDate = (v: string | null) => (v ? formatUtcDateTime(v).split(',')[0] : '—')

/** Banner on every admin page when the plan ends soon, has ended, or is view-only. */
export function SubscriptionBanner() {
  const q = useMySubscription()
  const s = q.data
  if (!s || s.state === 'ACTIVE') return null
  const red = s.state !== 'EXPIRING'
  const text =
    s.state === 'EXPIRING' ? `Your Restro Park plan ends in ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} (${utcDate(s.endDate)}).`
      : s.state === 'GRACE' ? `Your Restro Park plan has ended. Everything keeps working for ${s.graceDaysLeft} more day${s.graceDaysLeft === 1 ? '' : 's'}, then it becomes view only.`
        : s.state === 'READ_ONLY' ? 'Your Restro Park plan has ended: view only. New orders, bills and changes are blocked until it is renewed.'
          : 'This restaurant has no Restro Park plan.'
  return (
    <Link to="/subscription"
      className={`mb-6 flex items-center gap-3 rounded-xl px-4 py-3 ring-1 print:hidden ${red ? 'bg-red-50 text-red-900 ring-red-200 hover:bg-red-100' : 'bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100'}`}>
      <AlertTriangle className="size-5 shrink-0" />
      <span className="flex-1 font-medium">{text}{s.amountDue > 0 ? ` Amount due: ${formatMoney(s.amountDue)}.` : ''}</span>
      <span className="text-sm font-semibold underline">How to pay</span>
    </Link>
  )
}

/** The restaurant's plan, what it owes, how to pay, and past invoices. */
export default function Subscription() {
  const status = useMySubscription()
  const invoices = useQuery({ queryKey: ['my-subscription-invoices'], queryFn: () => api<SubInvoice[]>('/my-subscription/invoices') })
  const org = useOrganization().data
  const [printing, setPrinting] = useState<SubInvoice | null>(null)
  if (printing)
    return <InvoicePrint inv={printing} billedTo={{ name: org?.name ?? printing.restaurant, address: org?.address ?? null }}
      instructions={status.data?.paymentInstructions ?? null} onBack={() => setPrinting(null)} />
  const s = status.data
  return (
    <>
      <PageHeader title="Subscription" description="Your Restro Park plan and its invoices." />
      {status.isLoading ? <Spinner /> : status.error ? <ErrorBanner error={status.error} onRetry={() => status.refetch()} /> : s && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <div className="text-sm text-slate-500">Plan</div>
              <Badge tone={STATE[s.state].tone}>{STATE[s.state].label}</Badge>
            </div>
            <div className="mt-1 text-2xl font-semibold text-slate-900">{s.planName ?? '—'}</div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-slate-500">Started</dt><dd className="font-medium">{utcDate(s.startDate)}</dd></div>
              <div><dt className="text-slate-500">{s.daysLeft != null && s.daysLeft < 0 ? 'Ended' : 'Ends'}</dt><dd className="font-medium">{utcDate(s.endDate)}</dd></div>
              {s.daysLeft != null && s.daysLeft >= 0 && <div><dt className="text-slate-500">Days left</dt><dd className="font-medium">{s.daysLeft}</dd></div>}
              {s.state === 'GRACE' && <div><dt className="text-slate-500">View only from</dt><dd className="font-medium text-red-700">{utcDate(s.graceEnds)}</dd></div>}
            </dl>
            {s.state === 'READ_ONLY' && (
              <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                You can see all your data, reports and bills, but new orders, bills and changes are blocked until the plan is renewed.
              </p>
            )}
          </Card>
          <Card className="p-5">
            <div className="text-sm text-slate-500">Amount due</div>
            <div className={`mt-1 text-2xl font-semibold ${s.amountDue > 0 ? 'text-red-700' : 'text-slate-900'}`}>{formatMoney(s.amountDue)}</div>
            {s.openInvoices.map((i) => (
              <div key={i.id} className="mt-2 flex items-center justify-between text-sm">
                <span>{i.number} · {i.planName}, {i.days} days{i.dueDate ? ` · due ${fmtDate(i.dueDate)}` : ''}{i.overdue && <b className="ml-1 text-red-700">overdue</b>}</span>
                <Button variant="ghost" className="px-2" onClick={() => setPrinting(i)} aria-label={`Print ${i.number}`}><Printer className="size-4" /></Button>
              </div>
            ))}
            <div className="mt-4 text-sm font-medium text-slate-700">How to pay</div>
            <p className="mt-1 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              {s.paymentInstructions ?? 'Contact Restro Park to pay.'}
            </p>
            <p className="mt-2 text-xs text-slate-500">Once Restro Park records your payment, the plan is extended straight away.</p>
          </Card>
        </div>
      )}
      <h2 className="mb-2 text-sm font-semibold text-slate-700">Invoices</h2>
      <Card>
        {invoices.isLoading ? <Spinner /> : invoices.error ? <div className="p-4"><ErrorBanner error={invoices.error} onRetry={() => invoices.refetch()} /></div>
          : (invoices.data ?? []).length === 0 ? <EmptyState title="No invoices yet" /> : (
            <Table head={<><Th>Invoice</Th><Th>Plan</Th><Th>Issued</Th><Th className="text-right">Total</Th><Th>Status</Th><Th /></>}>
              {(invoices.data ?? []).map((i) => (
                <tr key={i.id}>
                  <Td className="font-medium text-slate-900">{i.number}</Td>
                  <Td>{i.planName} · {i.days} days</Td>
                  <Td>{fmtDate(i.issuedOn)}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(i.total)}</Td>
                  <Td>
                    {i.status === 'PAID' ? <Badge tone="green">Paid {fmtDate(i.paidOn)}</Badge> : <Badge tone={i.overdue ? 'red' : 'amber'}>{i.overdue ? 'Overdue' : 'Due'}</Badge>}
                  </Td>
                  <Td className="text-right"><Button variant="ghost" className="px-2" onClick={() => setPrinting(i)} aria-label={`Print ${i.number}`}><Printer className="size-4" /></Button></Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
    </>
  )
}

/** A printable Restro Park invoice (or receipt, once paid). */
export function InvoicePrint({ inv, billedTo, instructions, onBack }: {
  inv: SubInvoice; billedTo: { name: string; address: string | null }; instructions: string | null; onBack: () => void
}) {
  const paid = inv.status === 'PAID'
  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Button variant="secondary" onClick={onBack}><ArrowLeft className="size-4" /> Back</Button>
        <Button onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
      </div>
      <div className="mx-auto max-w-2xl rounded-xl bg-white p-8 text-sm ring-1 ring-slate-200 print:ring-0">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="text-xl font-bold text-brand-700">Restro Park</div>
            <div className="text-xs text-slate-500">by Saat Innovations</div>
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold">{paid ? 'Receipt' : 'Invoice'} {inv.number}</div>
            <div className="text-xs text-slate-500">Issued {fmtDate(inv.issuedOn)}{inv.dueDate && !paid ? ` · due ${fmtDate(inv.dueDate)}` : ''}</div>
          </div>
        </div>
        <div className="mt-4">
          <div className="text-xs text-slate-500">Billed to</div>
          <div className="font-semibold">{billedTo.name}</div>
          {billedTo.address && <div className="text-slate-600">{billedTo.address}</div>}
        </div>
        <table className="mt-6 w-full">
          <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead>
          <tbody>
            <tr className="border-b border-slate-100"><td className="py-2">Restro Park {inv.planName} plan · {inv.days} days</td><td className="py-2 text-right tabular-nums">{formatMoney(inv.amount)}</td></tr>
            {inv.discount > 0 && <tr className="border-b border-slate-100"><td className="py-2">Discount</td><td className="py-2 text-right tabular-nums">- {formatMoney(inv.discount)}</td></tr>}
            <tr className="font-semibold"><td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{formatMoney(inv.total)}</td></tr>
          </tbody>
        </table>
        {paid ? (
          <p className="mt-6 rounded-lg bg-emerald-50 p-3 text-emerald-800">
            Paid on {fmtDate(inv.paidOn)} by {inv.paymentMethod}{inv.reference ? ` (ref ${inv.reference})` : ''}.
            {inv.periodEnd && <> Plan runs {utcDate(inv.periodStart)} – {utcDate(inv.periodEnd)}.</>}
          </p>
        ) : (
          <div className="mt-6">
            <div className="text-xs font-medium text-slate-500">How to pay</div>
            <p className="mt-1 whitespace-pre-line">{instructions ?? 'Contact Restro Park to pay.'}</p>
          </div>
        )}
        {inv.note && <p className="mt-4 text-xs text-slate-500">{inv.note}</p>}
      </div>
    </>
  )
}
