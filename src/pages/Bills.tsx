import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { api } from '../lib/api'
import { useLiveConnected } from '../lib/live'
import { normalizeBill, type Page } from '../lib/types'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { useBranchScope } from '../lib/branchScope'
import { Badge, Card, EmptyState, ErrorBanner, Input, PageHeader, Pagination, Spinner, Table, Td, Th } from '../components/ui'

const PAGE_SIZE = 25

export default function Bills() {
  const live = useLiveConnected()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [branchId] = useBranchScope()
  useEffect(() => setPage(1), [branchId])
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const list = useQuery({
    queryKey: ['bills', page, query, branchId],
    // Live updates come over the websocket (SalesLive); only while it is down, check once a minute
    refetchInterval: live ? false : 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = query
        ? await api<Page<Record<string, unknown>[]>>(`/bills/search/${encodeURIComponent(query)}`, { query: { branchId } })
        : await api<Page<Record<string, unknown>[]>>('/bills', { query: { page, pageSize: PAGE_SIZE, branchId } })
      return { ...res, data: (res.data ?? []).map(normalizeBill) }
    },
  })
  const bills = list.data?.data ?? []

  return (
    <>
      <PageHeader title="Bills" description="Every bill issued from the POS, newest first." />
      <Card>
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Search invoice number or customer" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>
        {list.isLoading ? (
          <Spinner />
        ) : list.error ? (
          <div className="p-4">
            <ErrorBanner error={list.error} onRetry={() => list.refetch()} />
          </div>
        ) : bills.length === 0 ? (
          <EmptyState title={query ? 'No bills match your search' : 'No bills yet'} />
        ) : (
          <>
            <Table
              head={
                <>
                  <Th>Invoice</Th>
                  <Th>Date</Th>
                  <Th>Branch</Th>
                  <Th>Customer</Th>
                  <Th>Payment</Th>
                  <Th className="text-right">Sub total</Th>
                  <Th className="text-right">Grand total</Th>
                  <Th>Status</Th>
                </>
              }
            >
              {bills.map((b) => (
                <tr key={b.id} className={`hover:bg-slate-50/60 ${b.isVoid ? 'text-slate-400' : ''}`}>
                  <Td>
                    <Link to={`/bills/${b.id}`} className="font-medium text-brand-700 hover:underline">
                      {b.invoiceNumber || `#${b.id}`}
                    </Link>
                  </Td>
                  <Td>{formatUtcDateTime(b.billDate)}</Td>
                  <Td>{b.branchName || '—'}</Td>
                  <Td>{b.customer || '—'}</Td>
                  <Td>{b.paymentMode || '—'}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(b.subTotal)}</Td>
                  <Td className={`text-right font-medium tabular-nums ${b.isVoid ? 'line-through' : 'text-slate-900'}`}>
                    {formatMoney(b.grandTotal)}
                  </Td>
                  <Td>{b.isVoid ? <Badge tone="red">Void</Badge> : <Badge tone="green">Paid</Badge>}</Td>
                </tr>
              ))}
            </Table>
            {!query && <Pagination page={page} totalPages={list.data?.totalPage ?? 1} onChange={setPage} />}
          </>
        )}
      </Card>
    </>
  )
}
