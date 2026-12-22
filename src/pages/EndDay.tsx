import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { normalizeEndDay, type Page } from '../lib/types'
import { formatLocalDateTime, formatMoney } from '../lib/format'
import { Card, EmptyState, ErrorBanner, PageHeader, Pagination, Spinner, Table, Td, Th } from '../components/ui'

const PAGE_SIZE = 25

export default function EndDay() {
  const [page, setPage] = useState(1)
  const list = useQuery({
    queryKey: ['end-day', page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await api<Page<Record<string, unknown>[]>>('/end-day', { query: { page, pageSize: PAGE_SIZE } })
      return { ...res, data: (res.data ?? []).map(normalizeEndDay) }
    },
  })
  const rows = list.data?.data ?? []

  return (
    <>
      <PageHeader title="End of day" description="Day-closing reports submitted from each POS terminal." />
      <Card>
        {list.isLoading ? (
          <Spinner />
        ) : list.error ? (
          <div className="p-4">
            <ErrorBanner error={list.error} onRetry={() => list.refetch()} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="No end-of-day reports yet" />
        ) : (
          <>
            <Table
              head={
                <>
                  <Th>Closed at</Th>
                  <Th>Branch / terminal</Th>
                  <Th>Employee</Th>
                  <Th className="text-right">Bills</Th>
                  <Th>Invoice range</Th>
                  <Th className="text-right">Sales</Th>
                  <Th className="text-right">Net sales</Th>
                  <Th className="text-right">Tax</Th>
                  <Th className="text-right">Voids</Th>
                </>
              }
            >
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <Td>{formatLocalDateTime(r.addedDateTime)}</Td>
                  <Td>
                    {r.branchName || '—'}
                    {r.terminal && <span className="text-slate-400"> · {r.terminal}</span>}
                  </Td>
                  <Td>{r.employee || '—'}</Td>
                  <Td className="text-right tabular-nums">{r.totalBills}</Td>
                  <Td className="text-xs text-slate-500">{r.startingBill ? `${r.startingBill} → ${r.endingBill}` : 'No invoices'}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(r.totalSales)}</Td>
                  <Td className="text-right font-medium text-slate-900 tabular-nums">{formatMoney(r.totalNetSales)}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(r.totalTax)}</Td>
                  <Td className="text-right tabular-nums">{r.totalVoids}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={page} totalPages={list.data?.totalPage ?? 1} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  )
}
