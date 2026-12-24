import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useLiveConnected } from '../lib/live'
import type { KitchenItem } from '../lib/types'
import { formatUtcDateTime, utcIsoForLocal } from '../lib/format'
import { humanDuration, toSeconds } from '../lib/duration'
import { ticketNumber } from '../lib/ticket'
import { useBranchScope } from '../lib/branchScope'
import { useBranches } from './Branches'
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { DateRangePicker, rangeLabel, useDateRange } from '../components/DateRange'

export default function Kitchen() {
  const live = useLiveConnected()
  const { start, end, valid, pickerProps } = useDateRange('today')
  const [branchId] = useBranchScope()
  const branches = useBranches().data ?? []
  const branchName = branches.find((b) => String(b.id) === branchId)?.name
  const data = useQuery({
    queryKey: ['kitchen', start.toISOString(), end.toISOString()],
    enabled: valid,
    // Live updates come over the websocket (SalesLive); only while it is down, check once a minute
    refetchInterval: live ? false : 60_000,
    queryFn: () =>
      api<KitchenItem[]>('/orders/order-details/kot-bot', {
        method: 'POST',
        body: { startDate: utcIsoForLocal(start), endDate: utcIsoForLocal(end) },
      }),
  })

  // One branch chosen in the bar at the top: only its tickets
  const items = useMemo(
    () => (data.data ?? []).filter((r) => !branchName || r.branchName === branchName),
    [data.data, branchName],
  )

  const stats = useMemo(() => {
    const rows = items
    const done = rows.filter((r) => r.completeStatus && toSeconds(r.preparedTime) > 0)
    const timed = done.filter((r) => toSeconds(r.expectedPreparationTime) > 0)
    const late = timed.filter((r) => toSeconds(r.extraTime) > 0)
    const avgPrep = done.length ? done.reduce((s, r) => s + toSeconds(r.preparedTime), 0) / done.length : 0

    // Per dish: average actual vs expected time, slowest first
    const byDish = new Map<string, { name: string; count: number; total: number; expected: number; late: number }>()
    for (const r of done) {
      const d = byDish.get(r.itemName) ?? { name: r.itemName, count: 0, total: 0, expected: toSeconds(r.expectedPreparationTime), late: 0 }
      d.count++
      d.total += toSeconds(r.preparedTime)
      if (toSeconds(r.extraTime) > 0) d.late++
      byDish.set(r.itemName, d)
    }
    const dishes = [...byDish.values()].map((d) => ({ ...d, avg: d.total / d.count })).sort((a, b) => b.avg - a.avg)
    return {
      // Units (2 × momo = 2), not ticket lines
      total: rows.reduce((s, r) => s + (r.quantity || 0), 0),
      lines: rows.length,
      pending: rows.filter((r) => !r.completeStatus).reduce((s, r) => s + (r.quantity || 0), 0),
      done: done.length,
      avgPrep,
      onTimePct: timed.length ? Math.round(((timed.length - late.length) / timed.length) * 100) : null,
      dishes,
      recent: [...rows].sort((a, b) => (a.startTime < b.startTime ? 1 : -1)).slice(0, 50),
    }
  }, [items])

  return (
    <>
      <PageHeader title="Kitchen performance" description={`How fast the kitchen and bar prepare orders · ${branchName ?? 'All branches'} · ${rangeLabel(start, end)}`} />
      <DateRangePicker {...pickerProps} />
      {!valid ? (
        <ErrorBanner error={new Error('The start date must be before the end date.')} />
      ) : data.isLoading ? (
        <Spinner />
      ) : data.error ? (
        <ErrorBanner error={data.error} onRetry={() => data.refetch()} />
      ) : stats.total === 0 ? (
        <Card>
          <EmptyState title="No kitchen tickets in this period" />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Items sent" value={String(stats.total)} hint={`Plates/drinks, on ${stats.lines} ticket line${stats.lines === 1 ? '' : 's'}`} />
            <Kpi label="Still being prepared" value={String(stats.pending)} hint="Plates/drinks" />
            <Kpi label="Average prep time" value={humanDuration(stats.avgPrep)} />
            <Kpi label="On time" value={stats.onTimePct === null ? '—' : `${stats.onTimePct}%`} hint={stats.onTimePct === null ? 'Set prep times on products' : undefined} />
          </div>

          <Card>
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-slate-900">By dish, slowest first</h2>
            </div>
            {stats.dishes.length === 0 ? (
              <EmptyState title="No completed items yet" />
            ) : (
              <Table
                head={
                  <>
                    <Th>Dish</Th>
                    <Th className="text-right">Prepared</Th>
                    <Th className="text-right">Average time</Th>
                    <Th className="text-right">Target</Th>
                    <Th className="text-right">Late</Th>
                  </>
                }
              >
                {stats.dishes.map((d) => (
                  <tr key={d.name}>
                    <Td className="font-medium text-slate-900">{d.name}</Td>
                    <Td className="text-right tabular-nums">{d.count}</Td>
                    <Td className={`text-right tabular-nums ${d.expected && d.avg > d.expected ? 'font-medium text-red-700' : ''}`}>{humanDuration(d.avg)}</Td>
                    <Td className="text-right text-slate-500 tabular-nums">{d.expected ? humanDuration(d.expected) : 'Not set'}</Td>
                    <Td className="text-right tabular-nums">{d.expected ? `${d.late} of ${d.count}` : '—'}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          <Card>
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-slate-900">Latest tickets</h2>
            </div>
            <Table
              head={
                <>
                  <Th>Ordered</Th>
                  <Th>Ticket</Th>
                  <Th>Item</Th>
                  <Th className="text-right">Qty</Th>
                  <Th>Waiter</Th>
                  <Th className="text-right">Took</Th>
                  <Th>Status</Th>
                </>
              }
            >
              {stats.recent.map((r) => {
                const late = toSeconds(r.extraTime) > 0
                return (
                  <tr key={r.id}>
                    <Td>{formatUtcDateTime(r.startTime)}</Td>
                    <Td className="text-xs whitespace-nowrap">
                      {r.ticket ?? (r.kotId ? ticketNumber('KOT', r.branchCode, r.terminal, r.kotId) : r.botId ? ticketNumber('BOT', r.branchCode, r.terminal, r.botId) : '—')}
                      {r.orderId != null && (
                        <Link to={`/orders/${r.orderId}`} className="block text-slate-500 hover:underline">
                          #{r.orderId}{r.tableNumber ? ` · ${r.tableNumber}` : ''}
                        </Link>
                      )}
                    </Td>
                    <Td className="font-medium text-slate-900">{r.itemName}</Td>
                    <Td className="text-right tabular-nums">{r.quantity}</Td>
                    <Td>{r.employee || '—'}</Td>
                    <Td className="text-right tabular-nums">{r.completeStatus ? humanDuration(toSeconds(r.preparedTime)) : '—'}</Td>
                    <Td>
                      {!r.completeStatus ? (
                        <Badge tone="amber">{r.status || 'Pending'}</Badge>
                      ) : late ? (
                        <Badge tone="red">Late by {humanDuration(toSeconds(r.extraTime))}</Badge>
                      ) : (
                        <Badge tone="green">Done</Badge>
                      )}
                    </Td>
                  </tr>
                )
              })}
            </Table>
          </Card>
        </div>
      )}
    </>
  )
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </Card>
  )
}
