
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Download } from 'lucide-react'
import { api } from '../lib/api'
import type { FullReport } from '../lib/types'
import { formatMoney, utcIsoForLocal } from '../lib/format'
import { Button, Card, ErrorBanner, PageHeader, Spinner } from '../components/ui'
import { DateRangePicker, rangeLabel, useDateRange, ymd } from '../components/DateRange'
import { useScopeLabel } from '../components/ScopeBar'
import { useBranchScope } from '../lib/branchScope'

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export default function Reports() {
    const { start, end, valid: validRange, pickerProps } = useDateRange()
  const [branchId] = useBranchScope()
  const scope = useScopeLabel()

  const report = useQuery({
    queryKey: ['report', start.toISOString(), end.toISOString(), branchId],
    enabled: validRange,
    queryFn: () => api<FullReport>('/reports-stat', { method: 'POST', body: { startDate: utcIsoForLocal(start), endDate: utcIsoForLocal(end), branchId: branchId ? Number(branchId) : null } }),
  })
  const r = report.data
  const daily = (r?.dailySalesDTOList ?? []).map((d) => ({
    day: new Date(d.date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    date: d.date,
    sales: d.totalSales,
  }))
  const paymentModes = [...(r?.paymentModeSalesResponses ?? [])].sort((a, b) => b.totalSales - a.totalSales)
  const orderTypes = r?.orderTypeSalesResponses ?? []
  const typeRevenue = (t: string) => orderTypes.find((o) => o.orderType === t)?.total ?? 0
  

  return (
    <>
      <PageHeader
        title="Sales reports"
        description={`${scope} · ${rangeLabel(start, end)}`}
        actions={
          r && (
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(`sales-${ymd(start)}-to-${ymd(end)}.csv`, [
                  ['Date', 'Sales'],
                  ...daily.map((d) => [d.date, d.sales]),
                  [],
                  ['Item', 'Quantity sold'],
                  ...(r.bestSellingProducts ?? []).map((p) => [p.itemName, p.quantitySold]),
                  [],
                  ['Payment mode', 'Sales'],
                  ...paymentModes.map((p) => [p.paymentMode || 'Unknown', p.totalSales]),
                ])
              }
            >
              <Download className="size-4" /> Export CSV
            </Button>
          )
        }
      />

      <DateRangePicker {...pickerProps} />

      {!validRange ? (
        <ErrorBanner error={new Error('The start date must be before the end date.')} />
      ) : report.isLoading ? (
        <Spinner />
      ) : report.error ? (
        <ErrorBanner error={report.error} onRetry={() => report.refetch()} />
      ) : r ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Revenue" value={formatMoney(r.totalRevenue)} />
            <Kpi label="Orders" value={String(r.totalOrders ?? 0)} />
            <Kpi label="Average bill" value={formatMoney(r.avgRevenuePerOrder)} />
            <Kpi label="Guests served" value={String(r.totalGuest ?? 0)} />
          </div>

          <Card className="p-5">
            <h2 className="mb-4 font-semibold text-slate-900">Daily sales</h2>
            {daily.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">No sales in this period.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} minTickGap={8} />
                    <YAxis tickLine={false} axisLine={false} fontSize={12} width={70} />
                    <Tooltip formatter={(v) => formatMoney(Number(v))} cursor={{ fill: '#f8fafc' }} />
                    <Bar dataKey="sales" name="Sales" fill="#e03c00" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-4 font-semibold text-slate-900">Order types</h2>
              <div className="space-y-4">
                {[
                  { key: 'DINEIN', label: 'Dine-in', count: r.dineInOrders },
                  { key: 'TAKEAWAY', label: 'Takeaway', count: r.takeawayOrders },
                  { key: 'DELIVERY', label: 'Delivery', count: r.deliveryOrders },
                ].map((t) => (
                  <ShareBar
                    key={t.key}
                    label={t.label}
                    detail={`${t.count ?? 0} orders · ${formatMoney(typeRevenue(t.key))}`}
                    share={(t.count ?? 0) / Math.max(1, r.totalOrders ?? 0)}
                  />
                ))}
              </div>
            </Card>
            <Card className="p-5">
              <h2 className="mb-4 font-semibold text-slate-900">Payment modes</h2>
              {paymentModes.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No payments in this period.</p>
              ) : (
                <div className="space-y-4">
                  {paymentModes.map((p) => (
                    <ShareBar
                      key={p.paymentMode}
                      label={p.paymentMode || 'Unknown'}
                      detail={formatMoney(p.totalSales)}
                      share={p.totalSales / Math.max(1, paymentModes.reduce((s, x) => s + x.totalSales, 0))}
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <RankList title="Best-selling items" unit="sold" rows={(r.bestSellingProducts ?? []).map((p) => [p.itemName, p.quantitySold])} />
            <RankList title="Best-selling groups" unit="items" rows={(r.bestSellingCategories ?? []).map((c) => [c.categoryName || 'Ungrouped', c.totalSales])} />
          </div>
        </div>
      ) : null}
    </>
  )
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
    </Card>
  )
}

function ShareBar({ label, detail, share }: { label: string; detail: string; share: number }) {
  const pct = Math.round(share * 100)
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-medium text-slate-800">{label}</span>
        <span className="text-slate-500 tabular-nums">
          {detail} · {pct}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function RankList({ title, unit, rows }: { title: string; unit: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return (
    <Card className="p-5">
      <h2 className="mb-4 font-semibold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Nothing sold in this period.</p>
      ) : (
        <ol className="space-y-2.5">
          {rows.slice(0, 10).map(([name, qty], i) => (
            <li key={name} className="text-sm">
              <div className="flex justify-between">
                <span className="truncate">
                  <span className="mr-2 text-slate-400 tabular-nums">{i + 1}.</span>
                  {name}
                </span>
                <span className="ml-2 shrink-0 font-medium tabular-nums">
                  {qty} <span className="font-normal text-slate-400">{unit}</span>
                </span>
              </div>
              <div className="mt-1 h-1 rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-200" style={{ width: `${(qty / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
