import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, KeyRound, MonitorSmartphone, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner } from '../components/ui'
import { useToast } from '../components/toast'
import { useBranches } from './Branches'

interface Terminal {
  id: number
  code: string
  name: string
  branchId: number
  branchName: string
  status: 'WAITING' | 'PAIRED' | 'BLOCKED'
  pairingCode: string | null
  pairingCodeExpiresAt: string | null
  deviceName: string | null
  pairedAt: string | null
  lastSeenAt: string | null
  createdAt: string
}
interface TerminalList {
  terminals: Terminal[]
  used: number
  max: number | null
}

/** "5 minutes ago" style text for a UTC timestamp. */
function ago(utc: string | null) {
  if (!utc) return 'never'
  const ms = Date.now() - new Date(/[zZ]$/.test(utc) ? utc : utc + 'Z').getTime()
  const min = Math.round(ms / 60000)
  if (min < 2) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h ago`
  return formatUtcDateTime(utc)
}

export default function Terminals() {
  const qc = useQueryClient()
  const toast = useToast()
  const branches = useBranches()
  const q = useQuery({ queryKey: ['terminals'], queryFn: () => api<TerminalList>('/terminals') })
  const [editing, setEditing] = useState<Terminal | 'new' | null>(null)
  const [showCode, setShowCode] = useState<Terminal | null>(null)
  const [confirm, setConfirm] = useState<{ t: Terminal; action: 'repair' | 'block' | 'delete' } | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['terminals'] })

  const act = useMutation({
    mutationFn: ({ t, action }: { t: Terminal; action: 'repair' | 'block' | 'unblock' | 'delete' }) =>
      api<Terminal | undefined>(
        action === 'repair' ? `/terminals/${t.id}/pairing-code` : `/terminals/${t.id}/${action}`,
        { method: 'POST' },
      ),
    onSuccess: (res, { t, action }) => {
      refresh()
      setConfirm(null)
      if (action === 'repair' && res) setShowCode(res)
      else toast(`${t.name} ${action === 'block' ? 'blocked' : action === 'unblock' ? 'unblocked' : 'deleted'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })

  const data = q.data
  const groups = useMemo(() => {
    const map = new Map<string, Terminal[]>()
    for (const t of data?.terminals ?? []) map.set(t.branchName, [...(map.get(t.branchName) ?? []), t])
    return [...map.entries()]
  }, [data])
  const atLimit = data?.max != null && data.used >= data.max

  return (
    <>
      <PageHeader
        title="Terminals"
        description="Billing devices (POS phones or tablets). Each one is linked once with a pairing code, and can be blocked if it's lost."
        actions={
          <>
            {data?.max != null && (
              <span className={`text-sm ${atLimit ? 'font-medium text-red-700' : 'text-slate-500'}`}>
                {data.used} of {data.max} terminals on your plan
              </span>
            )}
            <Button onClick={() => setEditing('new')} disabled={atLimit || !branches.data?.some((b) => b.isActive)}
              title={atLimit ? 'Your plan’s terminal limit is reached' : undefined}>
              <Plus className="size-4" /> Add terminal
            </Button>
          </>
        }
      />
      <div className="mb-4 rounded-lg bg-white px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200">
        <b className="text-slate-900">T1 is the admin panel.</b> Orders and bills made here are numbered as terminal T1
        (e.g. bill TML-T1-25), so POS devices use T2, T3 and so on.
      </div>
      {(data?.terminals ?? []).some((t) => t.code.toUpperCase() === 'T1') && (
        <div className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          A POS device still uses code T1, so its bills share a number series with the admin panel. Edit it and give it another code (e.g. T5).
        </div>
      )}
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState title="No terminals yet">
            Add one for each POS device, e.g. “Counter 1”. Then enter its pairing code on the device after logging in.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-8">
          {groups.map(([branchName, list]) => (
            <section key={branchName}>
              <h2 className="mb-3 text-sm font-semibold text-slate-500 uppercase">{branchName}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((t) => (
                  <Card key={t.id} className="flex flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="grid size-10 place-items-center rounded-lg bg-slate-100 text-slate-600">
                          <MonitorSmartphone className="size-5" />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{t.name}</div>
                          <div className="text-xs text-slate-500">Code {t.code}</div>
                        </div>
                      </div>
                      {t.status === 'PAIRED' ? (
                        <Badge tone="green">Paired</Badge>
                      ) : t.status === 'BLOCKED' ? (
                        <Badge tone="red">Blocked</Badge>
                      ) : (
                        <Badge tone="amber">Waiting for device</Badge>
                      )}
                    </div>
                    <div className="mt-4 flex-1 space-y-1 text-sm text-slate-600">
                      {t.status === 'WAITING' ? (
                        t.pairingCode ? (
                          <button onClick={() => setShowCode(t)} className="font-medium text-brand-700 hover:underline">
                            Show pairing code
                          </button>
                        ) : (
                          <span>Pairing code expired. Create a new one.</span>
                        )
                      ) : (
                        <>
                          <div>Device: {t.deviceName || 'Unnamed device'}</div>
                          <div>Last seen: {ago(t.lastSeenAt)}</div>
                        </>
                      )}
                    </div>
                    <div className="mt-4 flex gap-1 border-t border-slate-100 pt-3">
                      <Button variant="ghost" className="px-2" onClick={() => setEditing(t)} title="Rename" aria-label={`Rename ${t.name}`}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        className="px-2"
                        onClick={() => (t.status === 'WAITING' ? act.mutate({ t, action: 'repair' }) : setConfirm({ t, action: 'repair' }))}
                        title={t.status === 'WAITING' ? 'New pairing code' : 'Pair a different device'}
                        aria-label={`New pairing code for ${t.name}`}
                      >
                        <KeyRound className="size-4" />
                      </Button>
                      {t.status === 'BLOCKED' ? (
                        <Button variant="ghost" className="px-2" onClick={() => act.mutate({ t, action: 'unblock' })} title="Unblock" aria-label={`Unblock ${t.name}`}>
                          <Play className="size-4 text-emerald-600" />
                        </Button>
                      ) : (
                        <Button variant="ghost" className="px-2" onClick={() => setConfirm({ t, action: 'block' })} title="Block" aria-label={`Block ${t.name}`}>
                          <Ban className="size-4 text-amber-600" />
                        </Button>
                      )}
                      <Button variant="ghost" className="ml-auto px-2" onClick={() => setConfirm({ t, action: 'delete' })} title="Delete" aria-label={`Delete ${t.name}`}>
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
        <TerminalForm
          terminal={editing === 'new' ? null : editing}
          existing={data?.terminals ?? []}
          onClose={() => setEditing(null)}
          onSaved={(t, isNew) => {
            refresh()
            setEditing(null)
            if (isNew) setShowCode(t)
            else toast('Terminal updated')
          }}
        />
      )}
      {showCode && <PairingCode terminal={showCode} onClose={() => setShowCode(null)} />}
      <ConfirmDialog
        open={!!confirm}
        title={
          confirm?.action === 'block' ? `Block ${confirm.t.name}?` : confirm?.action === 'delete' ? `Delete ${confirm?.t.name}?` : `Pair a different device with ${confirm?.t.name}?`
        }
        message={
          confirm?.action === 'block'
            ? 'The paired device can no longer take orders or print bills until you unblock it. Use this if a device is lost or stolen.'
            : confirm?.action === 'delete'
              ? 'The device is disconnected and the terminal is removed. Past bills keep its name.'
              : 'The device paired now is disconnected straight away, and a new pairing code is created for the replacement device.'
        }
        confirmLabel={confirm?.action === 'block' ? 'Block' : confirm?.action === 'delete' ? 'Delete' : 'Create new code'}
        danger={confirm?.action !== 'repair'}
        loading={act.isPending}
        onConfirm={() => confirm && act.mutate(confirm)}
        onClose={() => setConfirm(null)}
      />
    </>
  )
}

function TerminalForm({
  terminal,
  existing,
  onClose,
  onSaved,
}: {
  terminal: Terminal | null
  existing: Terminal[]
  onClose: () => void
  onSaved: (t: Terminal, isNew: boolean) => void
}) {
  const branches = useBranches()
  const active = (branches.data ?? []).filter((b) => b.isActive)
  const [branchId, setBranchId] = useState<number | undefined>(terminal?.branchId ?? active[0]?.id)
  // Suggest the next free code in the branch: T2, T3, ... (T1 is the admin panel)
  const suggested = (() => {
    const used = new Set(existing.filter((t) => t.branchId === branchId).map((t) => t.code.toUpperCase()))
    let n = 2
    while (used.has(`T${n}`)) n++
    return `T${n}`
  })()
  const [code, setCode] = useState(terminal?.code ?? '')
  const [name, setName] = useState(terminal?.name ?? '')
  const effectiveCode = (code || (terminal ? '' : suggested)).trim().toUpperCase()
  const save = useMutation({
    mutationFn: () => {
      const body = { branchId, code: effectiveCode, name: name.trim() || `Counter ${effectiveCode.replace(/^T/, '')}` }
      return terminal ? api<Terminal>(`/terminals/${terminal.id}`, { method: 'PUT', body }) : api<Terminal>('/terminals', { method: 'POST', body })
    },
    onSuccess: (t) => onSaved(t, !terminal),
  })
  return (
    <Modal
      open
      title={terminal ? `Rename ${terminal.name}` : 'Add terminal'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} disabled={!branchId || !/^[A-Z0-9]{1,10}$/.test(effectiveCode)} onClick={() => save.mutate()}>
            {terminal ? 'Save' : 'Add and show pairing code'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        {!terminal && (
          <Field label="Branch">
            <Select value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value))}>
              {active.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-3 gap-4">
          <Field label="Code" hint="On tickets">
            <Input value={code} placeholder={terminal ? '' : suggested} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </Field>
          <div className="col-span-2">
            <Field label="Name">
              <Input value={name} placeholder="e.g. Counter 1, Bar" onChange={(e) => setName(e.target.value)} autoFocus />
            </Field>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function PairingCode({ terminal, onClose }: { terminal: Terminal; onClose: () => void }) {
  return (
    <Modal open title={`Pair a device with ${terminal.name}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <ol className="mb-5 list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>Open the POS app on the device and log in.</li>
        <li>When it asks for a pairing code, enter:</li>
      </ol>
      <div className="rounded-xl bg-slate-50 py-6 text-center ring-1 ring-slate-200">
        <div className="font-mono text-4xl font-semibold tracking-[0.3em] text-slate-900">{terminal.pairingCode ?? '——————'}</div>
        <div className="mt-2 text-xs text-slate-500">
          {terminal.pairingCodeExpiresAt ? `Valid until ${formatUtcDateTime(terminal.pairingCodeExpiresAt)} · works once` : 'Expired'}
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        {terminal.branchName} · {terminal.code}. The device will bill for this branch and show “{terminal.code}” on its kitchen tickets.
      </p>
    </Modal>
  )
}
