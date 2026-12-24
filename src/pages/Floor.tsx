import { useEffect, useState } from 'react'
import { useBranchScope } from '../lib/branchScope'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { seatsAt } from '../components/ordering'
import { api } from '../lib/api'
import { useLiveConnected, useLiveTopic } from '../lib/live'
import { formatMoney } from '../lib/format'
import { Card, EmptyState, ErrorBanner, PageHeader, Spinner } from '../components/ui'
import { useBranches } from './Branches'

interface TableStatus {
  id: number
  tableName: string
  capacity: number
  busy: boolean
  orderId: number | null
  guests: number | null
  since: string | null // restaurant local time
  amount: number | null
  terminal: string | null
  employee: string | null
  joinedTo: string | null
  mergedTables: string[] | null
}

function minutesSince(since: string | null): string {
  if (!since) return ''
  const min = Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / 60000))
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} h ${min % 60} min`
}

/** Live view of which tables are free or busy, from the orders on every POS. */
export default function Floor() {
  const branches = useBranches()
  const active = (branches.data ?? []).filter((b) => b.isActive)
  const [branchId, setBranchId] = useState<number | null>(null)
  const [scope] = useBranchScope()
  // Follows the branch chosen in the bar at the top; "all branches" = the first one
  useEffect(() => {
    if (scope && active.some((b) => String(b.id) === scope)) {
      if (branchId !== Number(scope)) setBranchId(Number(scope))
    } else if (branchId == null && active.length > 0) setBranchId(active[0].id)
  }, [active, branchId, scope])

  const branchCode = active.find((b) => b.id === branchId)?.code ?? null
  const live = useLiveConnected()
  const status = useQuery({
    queryKey: ['table-status', branchId],
    enabled: branchId != null,
    // The server pushes "tables changed" over the websocket. As a safety net the page also
    // checks once a minute (every 20 s while the connection is down).
    refetchInterval: live ? 60_000 : 20_000, // safety net even while live
    refetchOnWindowFocus: true, // back on this tab: check at once
    queryFn: () => api<TableStatus[]>(`/tables/status/${branchId}`),
  })
  useLiveTopic(
    branchCode ? `/topic/tables/${branchCode}` : null,
    () => void status.refetch(),
    () => void status.refetch(), // catch up after a reconnect
  )
  // Re-render every 30 s so "busy for N min" stays current between refreshes
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  const tables = status.data ?? []
  const busy = tables.filter((t) => t.busy)

  return (
    <>
      <PageHeader
        title="Live tables"
        description="Which tables are free or busy right now, from the orders on every POS."
        actions={
          <span className="inline-flex items-center gap-2 text-sm text-slate-600">
            <span className={`size-2.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {live ? 'Live' : 'Reconnecting… (checking every 20 s)'}
          </span>
        }
      />
      {active.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {active.map((b) => (
            <button
              key={b.id}
              onClick={() => setBranchId(b.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 ${
                b.id === branchId ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>
      )}
      {branches.isLoading || status.isLoading ? (
        <Spinner />
      ) : status.error ? (
        <ErrorBanner error={status.error} onRetry={() => status.refetch()} />
      ) : tables.length === 0 ? (
        <Card>
          <EmptyState title="No tables in this branch">
            Add tables under <Link to="/tables" className="text-brand-700 underline">Tables</Link>.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-6 text-sm text-slate-600">
            <span>
              <span className="mr-1.5 inline-block size-3 rounded-sm bg-white ring-1 ring-slate-300 align-middle" />
              <b className="text-slate-900">{tables.length - busy.length}</b> free
            </span>
            <span>
              <span className="mr-1.5 inline-block size-3 rounded-sm bg-brand-600 align-middle" />
              <b className="text-slate-900">{busy.length}</b> busy
            </span>
            <span>
              <b className="text-slate-900">{busy.reduce((s, t) => s + (t.guests ?? 0), 0)}</b> guests seated
            </span>
            <span>
              Open amount <b className="text-slate-900">{formatMoney(busy.reduce((s, t) => s + (t.amount ?? 0), 0))}</b>{' '}
              <span className="text-slate-400">(before VAT)</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {tables.map((t) =>
              t.busy ? (
                <Link
                  key={t.id}
                  to={t.orderId ? `/orders/${t.orderId}` : '/orders'}
                  className="rounded-xl bg-brand-600 p-4 text-white shadow-sm transition hover:bg-brand-700"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold">{t.tableName}</span>
                    <span className="text-xs text-white/80">{minutesSince(t.since)}</span>
                  </div>
                  {(t.joinedTo || (t.mergedTables?.length ?? 0) > 0) && (
                    <div className="mt-1 inline-block rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold">
                      {t.joinedTo ? `Joined with ${t.joinedTo}` : `+ ${t.mergedTables!.join(' + ')}`}
                    </div>
                  )}
                  <div className="mt-2 text-sm font-medium">{formatMoney(t.amount ?? 0)}</div>
                  <div className="mt-0.5 truncate text-xs text-white/80">
                    {[t.guests ? `${t.guests} guests` : null, t.terminal, t.employee].filter(Boolean).join(' · ')}
                  </div>
                  {(() => {
                    const seats = seatsAt(tables, t.tableName)
                    return t.guests && seats != null && t.guests > seats ? (
                      <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-300 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950">
                        {t.guests} guests, {seats} seats
                      </div>
                    ) : null
                  })()}
                </Link>
              ) : (
                <Link
                  key={t.id}
                  to={`/orders/new?branch=${branchId}&table=${encodeURIComponent(t.tableName)}`}
                  title={`New order on ${t.tableName}`}
                  className="rounded-xl bg-white p-4 ring-1 ring-slate-200 transition hover:ring-brand-300 hover:bg-brand-50"
                >
                  <div className="text-2xl font-bold text-slate-900">{t.tableName}</div>
                  <div className="mt-2 text-sm font-medium text-emerald-700">Free</div>
                  <div className="mt-0.5 text-xs text-slate-500">{t.capacity} seats · tap to order</div>
                </Link>
              ),
            )}
          </div>
        </>
      )}
    </>
  )
}
