import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { normalizeBranch, type Branch } from '../lib/types'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'

export function useBranches() {
  return useQuery({
    queryKey: ['branches'],
    queryFn: async () => (await api<Record<string, unknown>[]>('/branches')).map(normalizeBranch),
  })
}

export default function Branches() {
  const qc = useQueryClient()
  const toast = useToast()
  const branches = useBranches()
  const [editing, setEditing] = useState<Branch | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Branch | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['branches'] })

  const toggle = useMutation({
    mutationFn: (b: Branch) => api(`/branches/activate-deactivate/${b.id}`),
    onSuccess: (_, b) => {
      refresh()
      toast(`${b.name} ${b.isActive ? 'deactivated' : 'activated'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const remove = useMutation({
    mutationFn: (b: Branch) => api(`/branches/delete/${b.id}`),
    onSuccess: (_, b) => {
      refresh()
      setDeleting(null)
      toast(`${b.name} deleted`)
    },
    onError: (e) => toast(e.message, 'error'),
  })

  return (
    <>
      <PageHeader
        title="Branches"
        description="Each branch has its own tables, terminals and invoice numbering."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> Add branch
          </Button>
        }
      />
      <Card>
        {branches.isLoading ? (
          <Spinner />
        ) : branches.error ? (
          <div className="p-4">
            <ErrorBanner error={branches.error} onRetry={() => branches.refetch()} />
          </div>
        ) : (branches.data ?? []).length === 0 ? (
          <EmptyState title="No branches yet">Add your first branch to start taking orders.</EmptyState>
        ) : (
          <Table
            head={
              <>
                <Th>Name</Th>
                <Th>Code</Th>
                <Th>Address</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </>
            }
          >
            {branches.data!.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50/60">
                <Td className="font-medium text-slate-900">{b.name}</Td>
                <Td>
                  <Badge tone="brand">{b.code}</Badge>
                </Td>
                <Td>{b.address || '—'}</Td>
                <Td>{b.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" onClick={() => setEditing(b)} aria-label={`Edit ${b.name}`} title="Edit">
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" onClick={() => toggle.mutate(b)} aria-label={b.isActive ? `Deactivate ${b.name}` : `Activate ${b.name}`} title={b.isActive ? 'Deactivate' : 'Activate'}>
                      <Power className={`size-4 ${b.isActive ? 'text-emerald-600' : ''}`} />
                    </Button>
                    <Button variant="ghost" onClick={() => setDeleting(b)} aria-label={`Delete ${b.name}`} title="Delete">
                      <Trash2 className="size-4 text-red-600" />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {editing && (
        <BranchForm
          branch={editing === 'new' ? null : editing}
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
        title="Delete branch"
        message={
          <>
            Delete <strong>{deleting?.name}</strong>? Its POS terminals will no longer be able to log in to this branch. Past bills are kept.
          </>
        }
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

function BranchForm({ branch, onClose, onSaved }: { branch: Branch | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(branch?.name ?? '')
  const [code, setCode] = useState(branch?.code ?? '')
  const [address, setAddress] = useState(branch?.address ?? '')
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), code: code.trim().toUpperCase(), address: address.trim(), branchId: branch?.id ?? 0 }
      return branch ? api(`/branches/update/${branch.id}`, { method: 'PUT', body }) : api('/branches', { method: 'POST', body })
    },
    onSuccess: () => onSaved(branch ? 'Branch updated' : `${name} added`),
  })
  const valid = name.trim() && /^[A-Za-z0-9]{2,10}$/.test(code.trim())
  return (
    <Modal
      open
      title={branch ? `Edit ${branch.name}` : 'Add branch'}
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
            {branch ? 'Save changes' : 'Add branch'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Name" error={touched && !name.trim() ? 'Name is required' : undefined}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field
          label="Branch code"
          hint="2–10 letters or digits. Appears in every bill number, e.g. TML-T1-1."
          error={touched && !/^[A-Za-z0-9]{2,10}$/.test(code.trim()) ? '2–10 letters or digits' : undefined}
        >
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </Field>
        {branch && code.trim().toUpperCase() !== branch.code && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">
            Changing the code starts a new invoice number sequence and changes the kitchen display channel. Do it only between business days.
          </p>
        )}
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
