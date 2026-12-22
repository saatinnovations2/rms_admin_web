import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Button, Card, ErrorBanner, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import type { Overview as OverviewData, RestaurantSummary } from './types'
import { StatusBadge, formatDate } from './common'

export default function Overview() {
  const q = useQuery({ queryKey: ['platform', 'overview'], queryFn: () => api<OverviewData>('/platform/overview') })
  if (q.isLoading) return <Spinner />
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
  const o = q.data!
  return (
    <>
      <PageHeader
        title="Overview"
        description="All restaurants using Restro Park."
        actions={
          <Link to="/platform/restaurants/new">
            <Button>
              <Plus className="size-4" /> Register restaurant
            </Button>
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Restaurants" value={o.restaurants} />
        <Kpi label="Active" value={o.active} />
        <Kpi label="Expiring in 14 days" value={o.expiringSoon} tone={o.expiringSoon ? 'amber' : undefined} />
        <Kpi label="Expired or suspended" value={o.expired + o.suspended} tone={o.expired + o.suspended ? 'red' : undefined} />
        <Card className="col-span-2 p-5 lg:col-span-1">
          <p className="text-sm text-slate-500">Monthly value</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{formatMoney(o.monthlyRecurringValue)}</p>
          <p className="mt-1 text-xs text-slate-400">Active plans, per 30 days</p>
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-slate-500 uppercase">Needs attention</h2>
      <Card>
        {o.needsAttention.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">All restaurants are active. Nothing to follow up.</p>
        ) : (
          <RestaurantTable rows={o.needsAttention} />
        )}
      </Card>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-slate-500 uppercase">Newest restaurants</h2>
      <Card>{o.recent.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">No restaurants yet.</p> : <RestaurantTable rows={o.recent} />}</Card>
    </>
  )
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: 'amber' | 'red' }) {
  const color = tone === 'amber' ? 'text-amber-600' : tone === 'red' ? 'text-red-600' : 'text-slate-900'
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${color}`}>{value}</p>
    </Card>
  )
}

export function RestaurantTable({ rows }: { rows: RestaurantSummary[] }) {
  return (
    <Table
      head={
        <>
          <Th>Restaurant</Th>
          <Th>Plan</Th>
          <Th>Status</Th>
          <Th>Ends</Th>
          <Th className="text-right">Branches</Th>
          <Th className="text-right">Staff</Th>
          <Th className="text-right">Bills this month</Th>
        </>
      }
    >
      {rows.map((r) => (
        <tr key={r.id} className="hover:bg-slate-50/60">
          <Td>
            <Link to={`/platform/restaurants/${r.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
              {r.name}
            </Link>
            {r.address && <div className="text-xs text-slate-500">{r.address}</div>}
          </Td>
          <Td>{r.planName ?? '—'}</Td>
          <Td>
            <StatusBadge status={r.status} />
          </Td>
          <Td>
            {formatDate(r.subscriptionEnd)}
            {r.daysLeft != null && r.status !== 'SUSPENDED' && (
              <div className="text-xs text-slate-500">{r.daysLeft < 0 ? `${-r.daysLeft} days ago` : `${r.daysLeft} days left`}</div>
            )}
          </Td>
          <Td className="text-right tabular-nums">{r.branchCount}</Td>
          <Td className="text-right tabular-nums">{r.staffCount}</Td>
          <Td className="text-right tabular-nums">{r.billsThisMonth}</Td>
        </tr>
      ))}
    </Table>
  )
}
