import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Mail, MonitorSmartphone, Store } from 'lucide-react'
import { api } from '../lib/api'
import type { Organization as Org } from '../lib/types'
import { Button, Card, ErrorBanner, Field, Input, PageHeader, Select, Spinner } from '../components/ui'
import { useToast } from '../components/toast'
import { BillPrint, DEFAULT_BILL_TITLE } from '../components/BillPrint'

/** Headings offered for printed bills. "TAX INVOICE" is only for IRD-approved billing. */
const TITLES = ['ESTIMATE', 'PRE-BILL', 'BILL', 'TAX INVOICE'] as const

type Draft = {
  name: string; address: string; contactNumber: string; email: string; panNumber: string
  fiscalYearStart: string; fiscalYearEnd: string; billTitle: string; billFooter: string
}

const SAMPLE = {
  invoiceNumber: 'KTM-T2-25', fiscalYear: '2083/84', billDate: new Date().toISOString(), customer: 'Ram Sharma',
  paymentMode: 'Cash', items: [{ itemName: 'Chicken Momo', quantity: 2, price: 250 }, { itemName: 'Coke', quantity: 1, price: 120 }],
  subTotal: 620, discountAmount: 0, taxAmount: 80.6, grandTotal: 700.6, terminal: 'T2',
}

/** The restaurant's own details (printed on every bill) and its settings. */
export default function Organization() {
  const qc = useQueryClient()
  const toast = useToast()
  const org = useQuery({
    queryKey: ['organization'],
    queryFn: async () => (await api<Org[]>('/organizations'))[0] ?? null,
  })
  const [d, setD] = useState<Draft | null>(null)
  const [custom, setCustom] = useState(false)

  useEffect(() => {
    const o = org.data
    if (!o || d) return
    const title = (o.billTitle || DEFAULT_BILL_TITLE).toUpperCase()
    setCustom(!TITLES.includes(title as (typeof TITLES)[number]))
    setD({
      name: o.name ?? '', address: o.address ?? '', contactNumber: o.contactNumber ?? '', email: o.email ?? '',
      panNumber: o.panNumber ?? '', fiscalYearStart: o.fiscalYearStart ?? '', fiscalYearEnd: o.fiscalYearEnd ?? '',
      billTitle: title, billFooter: o.billFooter ?? '',
    })
  }, [org.data, d])

  const save = useMutation({
    mutationFn: (body: Draft) => api<Org>(`/organizations/update/${org.data!.id}`, {
      method: 'PUT',
      body: { ...body, name: body.name.trim(), billTitle: body.billTitle.trim(), billFooter: body.billFooter.trim() },
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['organization'] })
      toast('Saved. POS devices use it after their next sync (or next login).')
    },
    onError: (e) => toast(e.message, 'error'),
  })

  if (org.isLoading) return <Spinner />
  if (org.error) return <ErrorBanner error={org.error} onRetry={() => org.refetch()} />
  if (!org.data || !d) return <ErrorBanner error={new Error('Organization not found')} />

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })
  const nameMissing = !d.name.trim()

  return (
    <>
      <PageHeader
        title="Organization"
        description="Your restaurant's details and settings. The details are printed at the top of every bill."
        actions={<Button loading={save.isPending} disabled={nameMissing} onClick={() => save.mutate(d)}>Save changes</Button>}
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card className="p-5">
            <h2 className="mb-4 font-semibold text-slate-900">Details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Restaurant name" error={nameMissing ? 'Required' : undefined}><Input value={d.name} onChange={set('name')} /></Field>
              <Field label="PAN / VAT number"><Input value={d.panNumber} onChange={set('panNumber')} inputMode="numeric" /></Field>
              <Field label="Address"><Input value={d.address} onChange={set('address')} placeholder="e.g. Thamel, Kathmandu" /></Field>
              <Field label="Phone"><Input value={d.contactNumber} onChange={set('contactNumber')} /></Field>
              <Field label="Email"><Input type="email" value={d.email} onChange={set('email')} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fiscal year starts" hint="Set when the account was made"><Input value={d.fiscalYearStart || '—'} disabled /></Field>
                <Field label="Fiscal year ends"><Input value={d.fiscalYearEnd || '—'} disabled /></Field>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-1 font-semibold text-slate-900">Bill printing</h2>
            <p className="mb-4 text-sm text-slate-500">
              Bills follow the IRD layout. Until your billing software is approved by IRD, keep the heading as
              <b> ESTIMATE</b> (or PRE-BILL): only approved software may print "TAX INVOICE".
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Heading on bills">
                <Select
                  value={custom ? '__custom' : d.billTitle}
                  onChange={(e) => {
                    if (e.target.value === '__custom') { setCustom(true); return }
                    setCustom(false); setD({ ...d, billTitle: e.target.value })
                  }}
                >
                  {TITLES.map((t) => <option key={t} value={t}>{t}{t === 'ESTIMATE' ? ' (recommended)' : ''}</option>)}
                  <option value="__custom">Other…</option>
                </Select>
              </Field>
              {custom && (
                <Field label="Your heading" hint="Up to 40 characters, printed in capitals">
                  <Input value={d.billTitle} maxLength={40} onChange={(e) => setD({ ...d, billTitle: e.target.value.toUpperCase() })} />
                </Field>
              )}
            </div>
            {d.billTitle === 'TAX INVOICE' && (
              <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
                Use "TAX INVOICE" only if your billing system is registered with IRD.
              </div>
            )}
            <div className="mt-4">
              <Field label="Message at the bottom of bills" hint="Leave empty for “Thank you! Please visit again.”">
                <textarea
                  value={d.billFooter}
                  maxLength={500}
                  rows={3}
                  onChange={set('billFooter')}
                  className="block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  placeholder="e.g. Thank you! Wi-Fi: RestroPark / 12345678"
                />
              </Field>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-slate-900">More settings</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <SettingLink to="/branches" icon={Store} title="Branches" text="Outlets and their addresses" />
              <SettingLink to="/terminals" icon={MonitorSmartphone} title="Terminals" text="POS devices and pairing" />
              <SettingLink to="/email" icon={Mail} title="Email recipients" text="Who gets report emails" />
              <SettingLink to="/subscription" icon={CreditCard} title="Subscription" text="Plan and payments" />
            </div>
          </Card>
        </div>

        <Card className="h-fit p-5">
          <h2 className="mb-3 font-semibold text-slate-900">Bill preview</h2>
          <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
            <div className="rounded bg-white p-3 shadow-sm">
              <BillPrint org={d} bill={SAMPLE} printedBy="Cashier" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Sample bill. Thermal printers show the same lines in plain text.</p>
        </Card>
      </div>
    </>
  )
}

function SettingLink({ to, icon: Icon, title, text }: { to: string; icon: typeof Store; title: string; text: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg p-3 ring-1 ring-slate-200 hover:bg-slate-50 hover:ring-brand-300">
      <Icon className="size-5 text-brand-600" />
      <span><span className="block text-sm font-medium text-slate-900">{title}</span><span className="block text-xs text-slate-500">{text}</span></span>
    </Link>
  )
}
