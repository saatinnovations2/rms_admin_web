import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Printer, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { Button, ConfirmDialog, ErrorBanner, PageHeader, Select, Spinner } from '../components/ui'
import { QrCode } from '../components/QrCode'
import { useToast } from '../components/toast'
import { useBranchScope } from '../lib/branchScope'
import { useBranches } from './Branches'

interface TableQr { tableId: number; tableName: string; token: string }

/** The guest menu link of a table: this site's address + /m/<secret>. */
export const guestLink = (token: string) => `${window.location.origin}/m/${token}`

/** Printable QR codes for every table: guests scan, see the menu and order. */
export default function TableQrPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const branches = useBranches().data ?? []
  const [branchId, setBranchId] = useBranchScope() // '' = all branches; shared with the bar at the top
  const branch = Number(branchId) || branches[0]?.id
  const [renew, setRenew] = useState<TableQr | null>(null)
  const q = useQuery({
    queryKey: ['table-qr', branch],
    queryFn: () => api<TableQr[]>('/tables/qr-codes', { query: { branchId: branch } }),
    enabled: !!branch,
  })
  const again = useMutation({
    mutationFn: (t: TableQr) => api<TableQr>(`/tables/${t.tableId}/qr-code`, { method: 'POST' }),
    onSuccess: (t) => { qc.invalidateQueries({ queryKey: ['table-qr'] }); setRenew(null); toast(`New QR code for ${t.tableName}. Print it and replace the old one.`) },
  })
  const restaurant = branches.find((b) => b.id === branch)?.name
  return (
    <>
      <div className="print:hidden">
        <Link to="/tables" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="size-4" /> Tables</Link>
        <PageHeader
          title="Table QR codes"
          description="Print and stick one on each table. Guests scan it to see the menu and order; the order waits on the POS until a waiter accepts it."
          actions={<Button onClick={() => window.print()}><Printer className="size-4" /> Print</Button>}
        />
        {branches.length > 1 && (
          <div className="mb-4 w-44">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>
        )}
      </div>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 print:gap-6">
          {(q.data ?? []).map((t) => (
            <div key={t.tableId} className="flex flex-col items-center rounded-xl bg-white p-4 ring-1 ring-slate-200 print:break-inside-avoid print:ring-slate-400">
              <div className="text-xs uppercase tracking-wide text-slate-500">{restaurant}</div>
              <div className="mb-2 text-2xl font-bold text-slate-900">Table {t.tableName}</div>
              <QrCode value={guestLink(t.token)} size={150} label={`QR code for table ${t.tableName}`} />
              <div className="mt-2 text-center text-sm font-medium text-slate-700">Scan to see the menu &amp; order</div>
              <div className="mt-2 flex gap-2 print:hidden">
                <a href={guestLink(t.token)} target="_blank" rel="noreferrer" className="text-xs text-brand-700 hover:underline">Open</a>
                <button type="button" onClick={() => setRenew(t)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
                  <RefreshCw className="size-3" /> New code
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={!!renew} title={`New QR code for table ${renew?.tableName}?`}
        message="The old printed code stops working straight away. Use this if a code was copied or misused."
        confirmLabel="Make new code" loading={again.isPending} onConfirm={() => renew && again.mutate(renew)} onClose={() => setRenew(null)} />
    </>
  )
}
