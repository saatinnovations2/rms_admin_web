import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { api } from '../lib/api'
import { Button, Card, EmptyState, ErrorBanner, Input, PageHeader, Spinner } from '../components/ui'
import type { RestaurantStatus, RestaurantSummary } from './types'
import { RestaurantTable } from './Overview'

const FILTERS: { id: 'ALL' | RestaurantStatus; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'EXPIRING', label: 'Expiring' },
  { id: 'EXPIRED', label: 'Expired' },
  { id: 'SUSPENDED', label: 'Suspended' },
  { id: 'NO_PLAN', label: 'No plan' },
]

export default function Restaurants() {
  const q = useQuery({ queryKey: ['platform', 'restaurants'], queryFn: () => api<RestaurantSummary[]>('/platform/restaurants') })
  const [filter, setFilter] = useState<'ALL' | RestaurantStatus>('ALL')
  const [search, setSearch] = useState('')
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data ?? []).filter(
      (r) =>
        (filter === 'ALL' || r.status === filter) &&
        (!s || [r.name, r.email, r.panNumber, r.contactNumber, r.address].some((v) => v?.toLowerCase().includes(s))),
    )
  }, [q.data, filter, search])
  const count = (id: 'ALL' | RestaurantStatus) => (q.data ?? []).filter((r) => id === 'ALL' || r.status === id).length

  return (
    <>
      <PageHeader
        title="Restaurants"
        description="Every restaurant on the platform, with its plan and usage."
        actions={
          <Link to="/platform/restaurants/new">
            <Button>
              <Plus className="size-4" /> Register restaurant
            </Button>
          </Link>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Search name, PAN, phone, email" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                aria-pressed={filter === f.id}
                className={`rounded-full px-3 py-1 text-sm font-medium ${filter === f.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {f.label} <span className="opacity-60">{count(f.id)}</span>
              </button>
            ))}
          </div>
        </div>
        {q.isLoading ? (
          <Spinner />
        ) : q.error ? (
          <div className="p-4">
            <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={(q.data ?? []).length ? 'No restaurants match' : 'No restaurants yet'}>
            {(q.data ?? []).length === 0 && 'Register your first restaurant to get started.'}
          </EmptyState>
        ) : (
          <RestaurantTable rows={rows} />
        )}
      </Card>
    </>
  )
}
