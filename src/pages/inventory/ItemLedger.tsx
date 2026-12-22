import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { api } from '../../lib/api'
import { MOVE_LABEL, qty, useBranchPick, useInvItems, type Movement } from '../../lib/inventory'
import { formatMoney, formatUtcDateTime } from '../../lib/format'
import { Badge, Card, Chip, EmptyState, ErrorBanner, PageHeader, Spinner, Table, Td, Th } from '../../components/ui'
import { DateRangePicker, useDateRange, ymd } from '../../components/DateRange'

/** Every change to one item's stock: where it came from and where it went. */
export default function ItemLedger() {
  const id = Number(useParams().id)
  const [params, setParams] = useSearchParams()
  const { branches } = useBranchPick()
  const items = useInvItems()
  const item = items.data?.find((i) => i.id === id)
  const branchParam = params.get('branch')
  const branchId = branchParam ? Number(branchParam) : null
  const { start, end, valid, pickerProps } = useDateRange('30d')
  const moves = useQuery({
    queryKey: ['inv-moves', id, branchId, ymd(start), ymd(end)],
    enabled: valid,
    queryFn: () => api<Movement[]>(`/inventory/items/${id}/movements`, { query: { branchId: branchId ?? '', from: ymd(start), to: ymd(end) } }),
  })
  const rows = moves.data ?? []
  const refLink = (m: Movement) =>
    m.refType === 'BILL' && m.refId ? `/bills/${m.refId}`
      : m.refType === 'PURCHASE' && m.refId ? `/inventory/purchases/${m.refId}`
      : m.refType === 'PRODUCTION' ? '/inventory/production' : null

  return (
    <>
      <Link to="/inventory/stock" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Stock
      </Link>
      <PageHeader title={item ? `${item.name} · history` : 'Stock history'} description={item ? `All stock changes, in ${item.unit}. Newest first.` : undefined} />
      {branches.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Branch">
          <Chip selected={branchId == null} onClick={() => setParams({})}>All branches</Chip>
          {branches.map((b) => (
            <Chip key={b.id} selected={branchId === b.id} onClick={() => setParams({ branch: String(b.id) })}>{b.name}</Chip>
          ))}
        </div>
      )}
      <DateRangePicker {...pickerProps} />
      <Card>
        {moves.isLoading ? <Spinner /> : moves.error ? (
          <div className="p-4"><ErrorBanner error={moves.error} onRetry={() => moves.refetch()} /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="No stock changes in this period" />
        ) : (
          <Table
            head={
              <>
                <Th>When</Th>
                <Th>What</Th>
                <Th>Details</Th>
                <Th className="text-right">In / out</Th>
                <Th className="text-right">Cost</Th>
                <Th className="text-right">Stock after</Th>
              </>
            }
          >
            {rows.map((m) => {
              const link = refLink(m)
              return (
                <tr key={m.id} className="hover:bg-slate-50/60">
                  <Td className="whitespace-nowrap">{formatUtcDateTime(m.at)}</Td>
                  <Td>
                    <Badge tone={m.quantity >= 0 ? 'green' : m.type === 'WASTE' ? 'red' : 'slate'}>{MOVE_LABEL[m.type] ?? m.type}</Badge>
                    {branchId == null && branches.length > 1 && <div className="mt-0.5 text-xs text-slate-500">{m.branchName}</div>}
                  </Td>
                  <Td className="text-sm">
                    {m.refLabel && (link ? <Link to={link} className="text-brand-700 hover:underline">{m.refLabel}</Link> : m.refLabel)}
                    {(m.note || m.by) && <div className="text-xs text-slate-500">{[m.note, m.by && `by ${m.by}`].filter(Boolean).join(' · ')}</div>}
                  </Td>
                  <Td className={`text-right font-medium tabular-nums ${m.quantity >= 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                    {m.quantity > 0 ? '+' : ''}{qty(m.quantity, m.unit)}
                  </Td>
                  <Td className="text-right text-sm tabular-nums">
                    {formatMoney(Math.abs(m.value))}
                    <div className="text-xs text-slate-400">@ {formatMoney(m.unitCost)}</div>
                  </Td>
                  <Td className={`text-right tabular-nums ${m.balanceAfter < 0 ? 'font-semibold text-red-700' : ''}`}>{qty(m.balanceAfter, m.unit)}</Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
    </>
  )
}
