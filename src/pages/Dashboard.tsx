import { useEffect, useState, type ChangeEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Pencil } from 'lucide-react'
import { api } from '../lib/api'
import { useLiveConnected } from '../lib/live'
import type { DayStats, Organization, ReportStat } from '../lib/types'
import { formatMoney, utcIsoForLocal } from '../lib/format'
import { Button, Card, ErrorBanner, Field, Input, Modal, PageHeader, Spinner } from '../components/ui'
import { useToast } from '../components/toast'
import { useBranchScope } from '../lib/branchScope'

export function useOrganization() {
  return useQuery({
    queryKey: ['organization'],
    queryFn: async () => (await api<Organization[]>('/organizations'))[0] ?? null,
  })
}

function last7Days() {
  const end = new Date()
  end.setHours(23, 59, 59, 0)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - 6)
  return { startDate: utcIsoForLocal(start), endDate: utcIsoForLocal(end) }
}

export default function Dashboard() {
  const live = useLiveConnected()
  const org = useOrganization()
  const [branchId] = useBranchScope()
  const stats = useQuery({
    queryKey: ['stat-day', branchId],
    // Live updates come over the websocket (SalesLive); only while it is down, check once a minute
    refetchInterval: live ? false : 60_000,
    queryFn: () => api<DayStats>('/bills/stat-day', { query: { branchId } }),
  })
  const week = useQuery({
    queryKey: ['report', 'last7', branchId],
    queryFn: () => api<ReportStat>('/reports-stat', { method: 'POST', body: { ...last7Days(), branchId: branchId ? Number(branchId) : null } }),
  })
  const [editing, setEditing] = useState(false)

  const chartData = (week.data?.dailySalesDTOList ?? []).map((d) => ({
    day: new Date(d.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }),
    sales: d.totalSales,
  }))

  return (
    <>
      <PageHeader
        title={org.data?.name ?? 'Dashboard'}
        description={
          org.data
            ? [org.data.address, org.data.contactNumber, org.data.email, org.data.panNumber && `PAN ${org.data.panNumber}`]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        actions={
          org.data && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Edit details
            </Button>
          )
        }
      />
            {org.error != null && <ErrorBanner error={org.error} onRetry={() => org.refetch()} />}
      {org.data?.plan && <PlanBanner plan={org.data.plan} />}

      <h2 className="mb-3 text-sm font-semibold text-slate-500 uppercase">Today</h2>
      {stats.error != null ? (
        <ErrorBanner error={stats.error} onRetry={() => stats.refetch()} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Revenue" value={stats.data ? formatMoney(stats.data.totalRevenue) : '…'} />
          <Stat label="Bills" value={stats.data ? String(stats.data.totalBills) : '…'} />
          <Stat label="Discount" value={stats.data ? formatMoney(stats.data.totalDiscount) : '…'} />
          <Stat label="Tax" value={stats.data ? formatMoney(stats.data.totalTax) : '…'} />
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-1 font-semibold text-slate-900">Sales, last 7 days</h2>
          <p className="mb-4 text-sm text-slate-500">
            {week.data ? `${formatMoney(week.data.totalRevenue)} from ${week.data.totalOrders ?? 0} orders` : ' '}
          </p>
          {week.isLoading ? (
            <Spinner />
          ) : week.error ? (
            <ErrorBanner error={week.error} onRetry={() => week.refetch()} />
          ) : chartData.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-500">No sales in the last 7 days.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} width={70} />
                  <Tooltip formatter={(v) => formatMoney(Number(v))} cursor={{ fill: '#f1f5f9' }} />
                  <Bar dataKey="sales" name="Sales" fill="#e03c00" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Best sellers, last 7 days</h2>
          {week.isLoading ? (
            <Spinner />
          ) : (week.data?.bestSellingProducts ?? []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Nothing sold yet.</p>
          ) : (
            <ol className="space-y-2">
              {(week.data?.bestSellingProducts ?? []).slice(0, 8).map((p, i) => (
                <li key={p.itemName} className="flex items-center justify-between text-sm">
                  <span className="truncate">
                    <span className="mr-2 text-slate-400">{i + 1}.</span>
                    {p.itemName}
                  </span>
                  <span className="font-medium tabular-nums">{p.quantitySold}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {org.data && <EditOrganization open={editing} org={org.data} onClose={() => setEditing(false)} />}
    </>
  )
}

/** Subscription status; turns amber two weeks before it ends and red once it has. */
function PlanBanner({ plan }: { plan: NonNullable<Organization['plan']> }) {
  if (!plan.endTime) return null
  const end = new Date(/[zZ]$/.test(plan.endTime) ? plan.endTime : plan.endTime + 'Z')
  const daysLeft = Math.ceil((end.getTime() - Date.now()) / 864e5)
  const tone = daysLeft < 0 || plan.active === false ? 'red' : daysLeft <= 14 ? 'amber' : 'slate'
  const styles = {
    red: 'bg-red-50 text-red-800 ring-red-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    slate: 'bg-white text-slate-600 ring-slate-200',
  }[tone]
  return (
    <div className={`mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm ring-1 ${styles}`}>
      <span>
        <strong className="font-semibold">{plan.name ?? 'Subscription'}</strong> plan ·{' '}
        {daysLeft < 0 ? 'expired' : `renews or ends on ${end.toLocaleDateString('en-GB', { dateStyle: 'medium' })}`}
      </span>
      <span>
        {daysLeft < 0
          ? 'POS and admin logins are blocked until it is renewed.'
          : daysLeft <= 14
            ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left. Contact the software provider to renew.`
            : `${daysLeft} days left`}
      </span>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
    </Card>
  )
}

function EditOrganization({ open, org, onClose }: { open: boolean; org: Organization; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [form, setForm] = useState(org)
  useEffect(() => setForm(org), [org, open])
  const save = useMutation({
    mutationFn: () =>
      api(`/organizations/update/${org.id}`, {
        method: 'PUT',
        body: {
          name: form.name,
          address: form.address,
          contactNumber: form.contactNumber,
          email: form.email,
          panNumber: form.panNumber,
          fiscalYearStart: org.fiscalYearStart,
          fiscalYearEnd: org.fiscalYearEnd,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['organization'] })
      toast('Organization updated')
      onClose()
    },
  })
  const set = (k: keyof Organization) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  return (
    <Modal
      open={open}
      title="Edit organization"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate()} disabled={!form.name?.trim()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Name">
          <Input value={form.name ?? ''} onChange={set('name')} />
        </Field>
        <Field label="Address">
          <Input value={form.address ?? ''} onChange={set('address')} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Phone">
            <Input value={form.contactNumber ?? ''} onChange={set('contactNumber')} />
          </Field>
          <Field label="PAN number">
            <Input value={form.panNumber ?? ''} onChange={set('panNumber')} />
          </Field>
        </div>
        <Field label="Email">
          <Input type="email" value={form.email ?? ''} onChange={set('email')} />
        </Field>
      </div>
    </Modal>
  )
}
