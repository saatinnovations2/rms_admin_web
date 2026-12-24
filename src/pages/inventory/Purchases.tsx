import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { api } from '../../lib/api'
import { useBranchPick, useSuppliers, type Purchase } from '../../lib/inventory'
import { formatMoney } from '../../lib/format'
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Select, Spinner, Table, Td, Th } from '../../components/ui'
import { useBranchScope } from '../../lib/branchScope'
import { DateRangePicker, useDateRange, ymd } from '../../components/DateRange'

export default function Purchases() {
  const navigate = useNavigate()
  const { branches } = useBranchPick()
  const suppliers = useSuppliers()
  const [branchId, setBranchId] = useBranchScope() // '' = all branches; shared with the bar at the top
  const [supplierId, setSupplierId] = useState('')
  const { start, end, valid, pickerProps } = useDateRange('month')
  const list = useQuery({
    queryKey: ['inv-purchases', branchId, supplierId, ymd(start), ymd(end)],
    enabled: valid,
    queryFn: () => api<Purchase[]>('/inventory/purchases', { query: { branchId, supplierId, from: ymd(start), to: ymd(end) } }),
  })
  const rows = list.data ?? []
  const live = rows.filter((p) => !p.voided)
  const total = live.reduce((s, p) => s + p.total, 0)
  const due = live.reduce((s, p) => s + (p.total - p.paidAmount), 0)

  return (
    <>
      <PageHeader title="Purchases" description="Supplier bills. Each one adds its items to the branch's stock at their cost."
        actions={
          <Link to="/inventory/purchases/new" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-800">
            <Plus className="size-4" /> New purchase
          </Link>
        } />
      <DateRangePicker {...pickerProps} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {branches.length > 1 && (
          <div className="w-44">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>
        )}
        <div className="w-56">
          <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} aria-label="Supplier">
            <option value="">All suppliers</option>
            {(suppliers.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </div>
        {rows.length > 0 && (
          <span className="text-sm text-slate-600">
            {live.length} purchases · <b className="text-slate-900">{formatMoney(total)}</b>
            {due > 0.004 && <> · not paid <b className="text-red-700">{formatMoney(due)}</b></>}
          </span>
        )}
      </div>
      <Card>
        {list.isLoading ? <Spinner /> : list.error ? (
          <div className="p-4"><ErrorBanner error={list.error} onRetry={() => list.refetch()} /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="No purchases in this period">Enter supplier bills with “New purchase”.</EmptyState>
        ) : (
          <Table head={<><Th>Date</Th><Th>#</Th><Th>Supplier</Th>{branches.length > 1 && <Th>Branch</Th>}<Th className="text-right">Total</Th><Th className="text-right">Paid then</Th><Th>Status</Th></>}>
            {rows.map((p) => (
              <tr key={p.id} className={`cursor-pointer hover:bg-slate-50/60 ${p.voided ? 'text-slate-400' : ''}`} onClick={() => navigate(`/inventory/purchases/${p.id}`)}>
                <Td className="whitespace-nowrap">{p.purchaseDate}</Td>
                <Td>
                  <span className="font-medium text-brand-700">#{p.id}</span>
                  {p.supplierBillNo && <div className="text-xs text-slate-500">bill {p.supplierBillNo}</div>}
                </Td>
                <Td className="font-medium">{p.supplierName}</Td>
                {branches.length > 1 && <Td>{p.branchName}</Td>}
                <Td className={`text-right tabular-nums ${p.voided ? 'line-through' : 'font-medium text-slate-900'}`}>{formatMoney(p.total)}</Td>
                <Td className="text-right tabular-nums">{p.paidAmount > 0 ? formatMoney(p.paidAmount) : '—'}</Td>
                <Td>
                  {p.voided ? <Badge tone="red">Voided</Badge>
                    : p.paidAmount + 0.004 >= p.total ? <Badge tone="green">Paid</Badge>
                    : <Badge tone="amber">On credit</Badge>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}
