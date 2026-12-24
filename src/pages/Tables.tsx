import { Link } from 'react-router-dom'
import { useBranchScope } from '../lib/branchScope'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power, Trash2, Users as UsersIcon } from 'lucide-react'
import { api } from '../lib/api'
import { normalizeTable, type RestTable } from '../lib/types'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner } from '../components/ui'
import { useToast } from '../components/toast'
import { useBranches } from './Branches'

export default function Tables() {
  const qc = useQueryClient()
  const toast = useToast()
  const branches = useBranches()
  const [scope] = useBranchScope()
  const [branchFilter, setBranchFilter] = useState<number | 'all'>(scope ? Number(scope) : 'all')
  useEffect(() => setBranchFilter(scope ? Number(scope) : 'all'), [scope])
  const [editing, setEditing] = useState<RestTable | 'new' | null>(null)
  const [deleting, setDeleting] = useState<RestTable | null>(null)
  const tables = useQuery({
    queryKey: ['tables'],
    queryFn: async () => (await api<Record<string, unknown>[]>('/tables')).map(normalizeTable),
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['tables'] })

  const toggle = useMutation({
    mutationFn: (t: RestTable) => api(`/tables/activate-deactivate/${t.id}`),
    onSuccess: (_, t) => {
      refresh()
      toast(`Table ${t.tableName} ${t.isActive ? 'deactivated' : 'activated'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (t: RestTable) => api(`/tables/delete/${t.id}`),
    onSuccess: (_, t) => {
      refresh()
      setDeleting(null)
      toast(`Table ${t.tableName} deleted`)
    },
    onError: (e) => toast(e.message, 'error'),
  })

  // Group tables by branch for display
  const groups = useMemo(() => {
    const list = (tables.data ?? []).filter((t) => branchFilter === 'all' || t.branchId === branchFilter)
    const map = new Map<string, RestTable[]>()
    for (const t of list.sort((a, b) => a.tableName.localeCompare(b.tableName, undefined, { numeric: true }))) {
      const key = t.branchName || 'Unknown branch'
      map.set(key, [...(map.get(key) ?? []), t])
    }
    return [...map.entries()]
  }, [tables.data, branchFilter])

  return (
    <>
      <PageHeader
        title="Tables"
        description="Dining tables waiters can pick on the POS."
        actions={
          <>
            <Link to="/tables/qr" className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
              QR codes
            </Link>
            <div className="w-44">
            <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="Filter by branch">
              <option value="all">All branches</option>
              {(branches.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
                            ))}
            </Select>
            </div>
            <Button onClick={() => setEditing('new')} disabled={(branches.data ?? []).length === 0}>
              <Plus className="size-4" /> Add table
            </Button>
          </>
        }
      />
      {tables.isLoading ? (
        <Spinner />
      ) : tables.error ? (
        <ErrorBanner error={tables.error} onRetry={() => tables.refetch()} />
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState title="No tables yet">{(branches.data ?? []).length === 0 ? 'Add a branch first.' : 'Add tables for each branch.'}</EmptyState>
        </Card>
      ) : (
        <div className="space-y-8">
          {groups.map(([branchName, list]) => (
            <section key={branchName}>
              <h2 className="mb-3 text-sm font-semibold text-slate-500 uppercase">
                {branchName} <span className="font-normal normal-case">· {list.length} tables</span>
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {list.map((t) => (
                  <Card key={t.id} className={`p-4 ${t.isActive ? '' : 'opacity-60'}`}>
                    <div className="flex items-start justify-between">
                      <div className="text-lg font-semibold text-slate-900">{t.tableName}</div>
                      {!t.isActive && <Badge tone="red">Off</Badge>}
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                      <UsersIcon className="size-3.5" /> {t.capacity} seats
                    </div>
                    <div className="mt-3 flex gap-1 border-t border-slate-100 pt-2">
                      <Button variant="ghost" className="px-2" onClick={() => setEditing(t)} aria-label={`Edit table ${t.tableName}`} title="Edit">
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" className="px-2" onClick={() => toggle.mutate(t)} aria-label={t.isActive ? `Deactivate table ${t.tableName}` : `Activate table ${t.tableName}`} title={t.isActive ? 'Deactivate' : 'Activate'}>
                        <Power className={`size-4 ${t.isActive ? 'text-emerald-600' : ''}`} />
                      </Button>
                      <Button variant="ghost" className="px-2" onClick={() => setDeleting(t)} aria-label={`Delete table ${t.tableName}`} title="Delete">
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <TableForm
          table={editing === 'new' ? null : editing}
          defaultBranch={branchFilter === 'all' ? branches.data?.[0]?.id : branchFilter}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            refresh()
            setEditing(null)
            toast(msg)
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete table"
        message={<>Delete table <strong>{deleting?.tableName}</strong>?</>}
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

function TableForm({
  table,
  defaultBranch,
  onClose,
  onSaved,
}: {
  table: RestTable | null
  defaultBranch?: number
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const branches = useBranches()
  const [tableName, setTableName] = useState(table?.tableName ?? '')
  const [capacity, setCapacity] = useState(table?.capacity ?? 4)
  const [branchId, setBranchId] = useState<number | undefined>(table?.branchId ?? defaultBranch)
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: () => {
      const body = { tableName: tableName.trim(), capacity, branchId }
      return table ? api(`/tables/update/${table.id}`, { method: 'PUT', body }) : api('/tables', { method: 'POST', body })
    },
    onSuccess: () => onSaved(table ? 'Table updated' : `Table ${tableName} added`),
  })
  const valid = tableName.trim() && branchId && capacity > 0
  return (
    <Modal
      open
      title={table ? `Edit table ${table.tableName}` : 'Add table'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onClick={() => {
              setTouched(true)
              if (valid) save.mutate()
            }}
          >
            {table ? 'Save changes' : 'Add table'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Branch">
          <Select value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value))}>
            {(branches.data ?? []).filter((b) => b.isActive || b.id === branchId).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Table name / number" error={touched && !tableName.trim() ? 'Required' : undefined}>
            <Input value={tableName} onChange={(e) => setTableName(e.target.value)} autoFocus placeholder="e.g. T5" />
          </Field>
          <Field label="Seats" error={touched && !(capacity > 0) ? 'At least 1' : undefined}>
            <Input type="number" min={1} value={capacity || ''} onChange={(e) => setCapacity(e.target.valueAsNumber)} />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
