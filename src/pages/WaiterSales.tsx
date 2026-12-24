import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Card, EmptyState, ErrorBanner, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { DateRangePicker, useDateRange, ymd } from '../components/DateRange'
import { useBranchScope } from '../lib/branchScope'
import { useBranches } from './Branches'

interface WaiterRow {
  waiter: string; items: number; itemsValue: number; orders: number; bills: number; billed: number
  discounts: number; guests: number; averageBill: number; voidedItems: number; voidedValue: number
}

/** Sales per waiter: what each one sold, the bills of orders they opened, and voids. */
export default function WaiterSales() {
  const branches = useBranches().data ?? []
  const [branchId, setBranchId] = useBranchScope() // '' = all branches; shared with the bar at the top
  const { start, end, pickerProps } = useDateRange('7d')
  const q = useQuery({
    queryKey: ['report', 'waiters', branchId, ymd(start), ymd(end)],
    queryFn: () => api<WaiterRow[]>('/reports/waiters', { query: { branchId, from: ymd(start), to: ymd(end) } }),
    placeholderData: keepPreviousData,
  })
  const rows = q.data ?? []
  const top = Math.max(1, ...rows.map((r) => r.itemsValue))
  const total = rows.reduce((s, r) => s + r.itemsValue, 0)
  return (
    <>
      <PageHeader title="Waiter sales" description="Items each waiter added to orders (before VAT), the bills of orders they opened, guests served, and items they voided." />
      <DateRangePicker {...pickerProps} />
      {branches.length > 1 && (
        <div className="mb-4 w-44">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
      )}
      <Card>
        {q.isLoading ? <Spinner /> : q.error ? <div className="p-4"><ErrorBanner error={q.error} onRetry={() => q.refetch()} /></div>
          : rows.length === 0 ? <EmptyState title="No sales in this period" /> : (
            <Table head={<>
              <Th>Waiter</Th><Th className="text-right">Items sold</Th><Th className="w-1/4">Share</Th><Th className="text-right">Orders</Th>
              <Th className="text-right">Bills</Th><Th className="text-right">Avg bill</Th><Th className="text-right">Guests</Th><Th className="text-right">Voided</Th>
            </>}>
              {rows.map((r) => (
                <tr key={r.waiter}>
                  <Td className="font-medium text-slate-900">{r.waiter}</Td>
                  <Td className="text-right tabular-nums"><b>{formatMoney(r.itemsValue)}</b><div className="text-xs text-slate-500">{r.items} items</div></Td>
                  <Td>
                    <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${(r.itemsValue / top) * 100}%` }} /></div>
                    <div className="mt-0.5 text-xs text-slate-500">{total > 0 ? Math.round((r.itemsValue / total) * 100) : 0}%</div>
                  </Td>
                  <Td className="text-right tabular-nums">{r.orders}</Td>
                  <Td className="text-right tabular-nums">{r.bills}<div className="text-xs text-slate-500">{formatMoney(r.billed)}</div></Td>
                  <Td className="text-right tabular-nums">{r.bills ? formatMoney(r.averageBill) : '—'}</Td>
                  <Td className="text-right tabular-nums">{r.guests || '—'}</Td>
                  <Td className={`text-right tabular-nums ${r.voidedItems > 0 ? 'text-red-700' : 'text-slate-400'}`}>
                    {r.voidedItems > 0 ? <>{r.voidedItems}<div className="text-xs">{formatMoney(r.voidedValue)}</div></> : '—'}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
    </>
  )
}
