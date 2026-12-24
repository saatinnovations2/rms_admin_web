import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Badge, Card, Chip, EmptyState, ErrorBanner, Input, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { DateRangePicker, useDateRange, ymd } from '../components/DateRange'
import { useBranches } from './Branches'
import { useBranchScope } from '../lib/branchScope'

type Category = 'STAR' | 'POPULAR_LOW_PROFIT' | 'PROFITABLE_FEW_SALES' | 'WEAK' | 'NO_RECIPE' | 'NOT_SOLD'

interface Dish {
  productId: number; name: string; group: string | null; active: boolean; quantity: number; sales: number
  averagePrice: number; unitCost: number | null; cost: number | null; profit: number | null
  profitPerPlate: number | null; marginPercent: number | null; salesSharePercent: number; category: Category
}
interface MenuReportData {
  totals: {
    quantity: number; sales: number; cost: number; profit: number; foodCostPercent: number | null
    averageProfitPerPlate: number | null; stars: number; popularLowProfit: number; profitableFewSales: number
    weak: number; noRecipe: number; notSold: number
  }
  dishes: Dish[]
}

const CATEGORIES: Record<Category, { label: string; tone: 'green' | 'amber' | 'blue' | 'red' | 'slate'; advice: string }> = {
  STAR: { label: 'Star', tone: 'green', advice: 'Sells well and earns well. Keep the quality and show it first on the menu.' },
  POPULAR_LOW_PROFIT: { label: 'Popular, low profit', tone: 'amber', advice: 'Guests love it but it earns little. Raise the price a little or cut the recipe cost.' },
  PROFITABLE_FEW_SALES: { label: 'Profitable, few sales', tone: 'blue', advice: 'Earns well but few order it. Promote it: waiter suggestions, better menu spot, a combo.' },
  WEAK: { label: 'Weak', tone: 'red', advice: 'Sells little and earns little. Rework it or take it off the menu.' },
  NO_RECIPE: { label: 'No recipe cost', tone: 'slate', advice: 'Add a recipe so its cost and profit can be worked out.' },
  NOT_SOLD: { label: 'Not sold', tone: 'slate', advice: 'Not ordered in this period.' },
}

/** Menu engineering: each dish by how much it sells and how much it earns per plate. */
export default function MenuReport() {
  const branches = useBranches().data ?? []
  const [branchId, setBranchId] = useBranchScope() // '' = all branches; shared with the bar at the top
  const { start, end, pickerProps } = useDateRange('30d')
  const [filter, setFilter] = useState<Category | 'ALL'>('ALL')
  const [search, setSearch] = useState('')
  const q = useQuery({
    queryKey: ['report', 'menu', branchId, ymd(start), ymd(end)],
    queryFn: () => api<MenuReportData>('/reports/menu', { query: { branchId, from: ymd(start), to: ymd(end) } }),
    placeholderData: keepPreviousData,
  })
  const t = q.data?.totals
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data?.dishes ?? []).filter(
      (d) => (filter === 'ALL' || d.category === filter) && (!s || d.name.toLowerCase().includes(s) || (d.group ?? '').toLowerCase().includes(s)),
    )
  }, [q.data, filter, search])
  const counts: Record<Category, number> = {
    STAR: t?.stars ?? 0, POPULAR_LOW_PROFIT: t?.popularLowProfit ?? 0, PROFITABLE_FEW_SALES: t?.profitableFewSales ?? 0,
    WEAK: t?.weak ?? 0, NO_RECIPE: t?.noRecipe ?? 0, NOT_SOLD: t?.notSold ?? 0,
  }

  return (
    <>
      <PageHeader
        title="Menu report"
        description="Which dishes sell and which earn. Sales are what guests paid (bill discounts shared out, before VAT); cost comes from each dish's recipe."
      />
      <DateRangePicker {...pickerProps} />
      {branches.length > 1 && (
        <div className="mb-4 w-44">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
      )}

      {q.isLoading ? <Spinner /> : q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : t && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Plates sold" value={t.quantity.toLocaleString()} />
            <Stat label="Sales" value={formatMoney(t.sales)} />
            <Stat label="Recipe cost" value={t.foodCostPercent != null ? formatMoney(t.cost) : 'Unknown'} sub={t.foodCostPercent != null ? 'dishes with a recipe' : 'no dish sold has a recipe cost'} />
            <Stat label="Profit" value={t.foodCostPercent != null ? formatMoney(t.profit) : 'Unknown'} sub={t.foodCostPercent == null ? 'add recipes to see profit' : t.averageProfitPerPlate != null ? `${formatMoney(t.averageProfitPerPlate)} a plate on average` : undefined} />
            <Stat label="Food cost" value={t.foodCostPercent != null ? `${t.foodCostPercent}%` : 'Unknown'} sub="of sales, dishes with a recipe" />
          </div>

          <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {(['STAR', 'POPULAR_LOW_PROFIT', 'PROFITABLE_FEW_SALES', 'WEAK'] as Category[]).map((c) => (
              <button
                key={c}
                onClick={() => setFilter(filter === c ? 'ALL' : c)}
                className={`rounded-xl bg-white p-4 text-left ring-1 transition hover:ring-brand-300 ${filter === c ? 'ring-2 ring-brand-500' : 'ring-slate-200'}`}
              >
                <div className="flex items-center justify-between">
                  <Badge tone={CATEGORIES[c].tone}>{CATEGORIES[c].label}</Badge>
                  <span className="text-2xl font-semibold tabular-nums text-slate-900">{counts[c]}</span>
                </div>
                <p className="mt-2 text-xs text-slate-600">{CATEGORIES[c].advice}</p>
              </button>
            ))}
          </div>

          {counts.NO_RECIPE > 0 && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
              {counts.NO_RECIPE} {counts.NO_RECIPE === 1 ? 'dish was' : 'dishes were'} sold without a recipe, so their profit is unknown.{' '}
              <Link to="/inventory/recipes" className="font-medium underline">Add recipes</Link>
            </p>
          )}

          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
              <Chip selected={filter === 'ALL'} onClick={() => setFilter('ALL')}>All</Chip>
              {(Object.keys(CATEGORIES) as Category[]).map((c) => (
                <Chip key={c} selected={filter === c} onClick={() => setFilter(c)}>
                  {CATEGORIES[c].label} · {counts[c]}
                </Chip>
              ))}
              <div className="ml-auto w-56">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dish or group" aria-label="Search dishes" />
              </div>
            </div>
            {rows.length === 0 ? (
              <EmptyState title={t.quantity === 0 ? 'No sales in this period' : 'No dishes match'} />
            ) : (
              <Table head={<>
                <Th>Dish</Th><Th className="text-right">Sold</Th><Th className="text-right">Sales</Th>
                <Th className="text-right">Cost a plate</Th><Th className="text-right">Profit a plate</Th>
                <Th className="text-right">Margin</Th><Th>What to do</Th>
              </>}>
                {rows.map((d) => (
                  <tr key={d.productId}>
                    <Td>
                      <div className="font-medium text-slate-900">{d.name}{!d.active && <span className="ml-1 text-xs text-slate-400">(inactive)</span>}</div>
                      {d.group && <div className="text-xs text-slate-500">{d.group}</div>}
                    </Td>
                    <Td className="text-right tabular-nums">
                      <b>{d.quantity}</b>
                      <div className="text-xs text-slate-500">{d.salesSharePercent}% of plates</div>
                    </Td>
                    <Td className="text-right tabular-nums">
                      {formatMoney(d.sales)}
                      {d.quantity > 0 && <div className="text-xs text-slate-500">{formatMoney(d.averagePrice)} avg</div>}
                    </Td>
                    <Td className="text-right tabular-nums">{d.unitCost != null ? formatMoney(d.unitCost) : <span className="text-slate-400">Unknown</span>}</Td>
                    <Td className={`text-right tabular-nums ${d.profitPerPlate != null && d.profitPerPlate < 0 ? 'text-red-700' : ''}`}>
                      {d.profitPerPlate != null ? formatMoney(d.profitPerPlate) : <span className="text-slate-400">Unknown</span>}
                    </Td>
                    <Td className="text-right tabular-nums">{d.marginPercent != null ? `${d.marginPercent}%` : <span className="text-slate-400">Unknown</span>}</Td>
                    <Td>
                      <Badge tone={CATEGORIES[d.category].tone}>{CATEGORIES[d.category].label}</Badge>
                      <div className="mt-0.5 max-w-64 text-xs text-slate-500">{CATEGORIES[d.category].advice}</div>
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
          <p className="mt-3 text-xs text-slate-500">
            Popular means it sold at least 70% of an average dish's plates in this period. Profitable means it earns at least the
            average profit a plate ({t.averageProfitPerPlate != null ? formatMoney(t.averageProfitPerPlate) : '—'}). Costs are today's
            recipe costs.
          </p>
        </>
      )}
    </>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}
