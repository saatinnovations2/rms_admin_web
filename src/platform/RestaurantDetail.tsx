import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, Copy, KeyRound, Pencil, Play, Plus, Power, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Badge, Button, Card, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import type { Plan, PlatformUser, RestaurantDetail as Detail } from './types'
import { RestaurantInvoices } from './Billing'
import { StatusBadge, USER_TYPE_LABEL, Usage, formatDate, generatePassword } from './common'

export default function RestaurantDetail() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const key = ['platform', 'restaurant', id]
  const q = useQuery({ queryKey: key, queryFn: () => api<Detail>(`/platform/restaurants/${id}`) })
  const [modal, setModal] = useState<null | 'edit' | 'plan' | 'suspend' | 'user'>(null)
  const [resetting, setResetting] = useState<PlatformUser | null>(null)

  const refresh = (d?: Detail) => {
    if (d) qc.setQueryData(key, d)
    qc.invalidateQueries({ queryKey: ['platform'] })
  }
  const reactivate = useMutation({
    mutationFn: () => api<Detail>(`/platform/restaurants/${id}/reactivate`, { method: 'POST' }),
    onSuccess: (d) => {
      refresh(d)
      toast('Restaurant reactivated')
    },
    onError: (e) => toast(e.message, 'error'),
  })
  const toggleUser = useMutation({
    mutationFn: (u: PlatformUser) => api(`/platform/users/${u.id}/active/${!u.active}`, { method: 'POST' }),
    onSuccess: (_, u) => {
      refresh()
      toast(`${u.fullName || u.username} ${u.active ? 'deactivated' : 'reactivated'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })

  if (q.isLoading) return <Spinner />
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
  const d = q.data!
  const r = d.restaurant

  return (
    <>
      <Link to="/platform/restaurants" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Restaurants
      </Link>
      <PageHeader
        title={r.name}
        description={[r.address, r.contactNumber, r.email, r.panNumber && `PAN ${r.panNumber}`].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            <Button variant="secondary" onClick={() => setModal('edit')}>
              <Pencil className="size-4" /> Edit details
            </Button>
            {r.status === 'SUSPENDED' ? (
              <Button onClick={() => reactivate.mutate()} loading={reactivate.isPending}>
                <Play className="size-4" /> Reactivate
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setModal('suspend')}>
                <Ban className="size-4" /> Suspend
              </Button>
            )}
          </>
        }
      />
      {r.status === 'SUSPENDED' && (
        <div className="mb-6 rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
          <strong>Suspended.</strong> No one at this restaurant can log in to the POS, kitchen display or admin panel.
          {r.suspendedReason && <> Reason: {r.suspendedReason}</>}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <p className="text-sm text-slate-500">Subscription</p>
              <p className="text-lg font-semibold text-slate-900">{r.planName ?? 'No plan'}</p>
            </div>
            <StatusBadge status={r.status} />
          </div>
          <dl className="mb-5 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Started</dt>
              <dd>{formatDate(r.subscriptionStart)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Ends</dt>
              <dd>
                {formatDate(r.subscriptionEnd)}
                {r.daysLeft != null && <span className="text-slate-500"> ({r.daysLeft < 0 ? `${-r.daysLeft}d ago` : `${r.daysLeft}d left`})</span>}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Customer since</dt>
              <dd>{formatDate(r.createdAt)}</dd>
            </div>
          </dl>
          <div className="space-y-3">
            <Usage label="Branches" used={r.branchCount} max={r.maxBranches} />
                        <Usage label="Staff logins" used={r.staffCount} max={r.maxEmployees} />
            <Usage label="POS terminals" used={r.terminalCount ?? 0} max={r.maxTerminals ?? null} />
            <Usage label="Bills this month" used={r.billsThisMonth} max={r.maxMonthlySales} />
          </div>
          <Button className="mt-5 w-full" onClick={() => setModal('plan')}>
            <RefreshCw className="size-4" /> Renew or change plan
          </Button>
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Logins</h2>
            <Button variant="secondary" onClick={() => setModal('user')}>
              <Plus className="size-4" /> Add login
            </Button>
          </div>
          <Table
            head={
              <>
                <Th>Name</Th>
                <Th>Email</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </>
            }
          >
            {d.users.map((u) => (
              <tr key={u.id}>
                <Td className="font-medium text-slate-900">{u.fullName || '—'}</Td>
                <Td>{u.username}</Td>
                <Td>{USER_TYPE_LABEL[u.type] ?? u.type}</Td>
                <Td>{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" onClick={() => setResetting(u)} aria-label={`Reset password for ${u.username}`} title="Reset password">
                      <KeyRound className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => toggleUser.mutate(u)}
                      aria-label={u.active ? `Deactivate ${u.username}` : `Reactivate ${u.username}`}
                      title={u.active ? 'Deactivate' : 'Reactivate'}
                    >
                      <Power className={`size-4 ${u.active ? 'text-emerald-600' : ''}`} />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
          {d.users.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No logins yet. Add an admin so the owner can sign in.</p>}
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-slate-500 uppercase">Subscription history</h2>
      <Card>
        <Table
          head={
            <>
              <Th>Plan</Th>
              <Th className="text-right">Price</Th>
              <Th>From</Th>
              <Th>To</Th>
              <Th>Added</Th>
              <Th />
            </>
          }
        >
          {d.subscriptions.map((s) => (
            <tr key={s.id}>
              <Td className="font-medium text-slate-900">{s.planName}</Td>
              <Td className="text-right tabular-nums">{formatMoney(s.price)}</Td>
              <Td>{formatDate(s.startDate)}</Td>
              <Td>{formatDate(s.endDate)}</Td>
              <Td>{formatDate(s.createdAt)}</Td>
              <Td>{s.current && <Badge tone="blue">Current</Badge>}</Td>
            </tr>
          ))}
        </Table>
      </Card>

      <RestaurantInvoices restaurantId={r.id} restaurantName={r.name} address={r.address} />

      {modal === 'edit' && <EditDetails detail={d} onClose={() => setModal(null)} onSaved={(x) => (refresh(x), setModal(null), toast('Details saved'))} />}
      {modal === 'plan' && <ChangePlan detail={d} onClose={() => setModal(null)} onSaved={(x) => (refresh(x), setModal(null), toast('Subscription updated'))} />}
      {modal === 'suspend' && <Suspend detail={d} onClose={() => setModal(null)} onSaved={(x) => (refresh(x), setModal(null), toast(`${r.name} suspended`))} />}
      {modal === 'user' && <AddLogin restaurantId={r.id} onClose={() => setModal(null)} onSaved={() => (refresh(), setModal(null))} />}
      {resetting && <ResetPassword user={resetting} onClose={() => setResetting(null)} />}
    </>
  )
}

function EditDetails({ detail, onClose, onSaved }: { detail: Detail; onClose: () => void; onSaved: (d: Detail) => void }) {
  const r = detail.restaurant
  const [f, setF] = useState({
    name: r.name,
    address: r.address ?? '',
    contactNumber: r.contactNumber ?? '',
    email: r.email ?? '',
    panNumber: r.panNumber ?? '',
    fiscalYearStart: detail.fiscalYearStart ?? '',
    fiscalYearEnd: detail.fiscalYearEnd ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({ mutationFn: () => api<Detail>(`/platform/restaurants/${r.id}`, { method: 'PUT', body: f }), onSuccess: onSaved })
  return (
    <Modal
      open
      wide
      title="Edit restaurant details"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} disabled={!f.name.trim()} onClick={() => save.mutate()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && (
          <div className="sm:col-span-2">
            <ErrorBanner error={save.error} />
          </div>
        )}
        <Field label="Name">
          <Input value={f.name} onChange={set('name')} />
        </Field>
        <Field label="PAN / VAT number">
          <Input value={f.panNumber} onChange={set('panNumber')} />
        </Field>
        <Field label="Phone">
          <Input value={f.contactNumber} onChange={set('contactNumber')} />
        </Field>
        <Field label="Email">
          <Input type="email" value={f.email} onChange={set('email')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Address">
            <Input value={f.address} onChange={set('address')} />
          </Field>
        </div>
        <Field label="Fiscal year starts">
          <Input value={f.fiscalYearStart} onChange={set('fiscalYearStart')} />
        </Field>
        <Field label="Fiscal year ends">
          <Input value={f.fiscalYearEnd} onChange={set('fiscalYearEnd')} />
        </Field>
      </div>
    </Modal>
  )
}

function ChangePlan({ detail, onClose, onSaved }: { detail: Detail; onClose: () => void; onSaved: (d: Detail) => void }) {
  const r = detail.restaurant
  const plans = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api<Plan[]>('/platform/plans') })
  const available = (plans.data ?? []).filter((p) => p.active)
  const [planId, setPlanId] = useState<number | null>(r.planId)
  const chosen = available.find((p) => p.id === planId) ?? available[0]
  const running = r.status === 'ACTIVE' || r.status === 'EXPIRING'
  const [mode, setMode] = useState<'EXTEND' | 'NOW'>(running ? 'EXTEND' : 'NOW')
  const [days, setDays] = useState('')
  const save = useMutation({
    mutationFn: () =>
      api<Detail>(`/platform/restaurants/${r.id}/subscription`, {
        method: 'POST',
        body: { planId: chosen?.id, mode, days: days ? Number(days) : null },
      }),
    onSuccess: onSaved,
  })
  const length = days ? Number(days) : (chosen?.durationInDays ?? 0)
  const start = mode === 'EXTEND' && running && r.subscriptionEnd ? new Date(r.subscriptionEnd + 'Z') : new Date()
  const end = new Date(start.getTime() + length * 864e5)

  return (
    <Modal
      open
      title="Renew or change plan"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} disabled={!chosen || !(length > 0)} onClick={() => save.mutate()}>
            Confirm
          </Button>
        </>
      }
    >
      {plans.isLoading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          {save.error && <ErrorBanner error={save.error} />}
          <Field label="Plan">
            <Select value={chosen?.id ?? ''} onChange={(e) => setPlanId(Number(e.target.value))}>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {Number(p.price) === 0 ? 'Free' : formatMoney(p.price)} · {p.durationInDays} days
                </option>
              ))}
            </Select>
          </Field>
          {running && (
            <fieldset className="space-y-2 text-sm">
              <legend className="mb-1 font-medium text-slate-700">Starts</legend>
              <label className="flex items-start gap-2">
                <input type="radio" checked={mode === 'EXTEND'} onChange={() => setMode('EXTEND')} className="mt-0.5" />
                <span>
                  When the current plan ends ({formatDate(r.subscriptionEnd)}) <span className="text-slate-500">· renewal, no days lost</span>
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" checked={mode === 'NOW'} onChange={() => setMode('NOW')} className="mt-0.5" />
                <span>
                  Today <span className="text-slate-500">· upgrade now; the rest of the current plan is dropped</span>
                </span>
              </label>
            </fieldset>
          )}
          <Field label="Length in days" hint={`Leave empty to use the plan's ${chosen?.durationInDays ?? ''} days`}>
            <Input type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} placeholder={String(chosen?.durationInDays ?? '')} />
          </Field>
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200">
            New period: <strong>{start.toLocaleDateString('en-GB', { dateStyle: 'medium' })}</strong> to{' '}
            <strong>{end.toLocaleDateString('en-GB', { dateStyle: 'medium' })}</strong>
          </p>
        </div>
      )}
    </Modal>
  )
}

function Suspend({ detail, onClose, onSaved }: { detail: Detail; onClose: () => void; onSaved: (d: Detail) => void }) {
  const [reason, setReason] = useState('')
  const save = useMutation({
    mutationFn: () => api<Detail>(`/platform/restaurants/${detail.restaurant.id}/suspend`, { method: 'POST', body: { reason } }),
    onSuccess: onSaved,
  })
  return (
    <Modal
      open
      title={`Suspend ${detail.restaurant.name}?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={save.isPending} onClick={() => save.mutate()}>
            Suspend
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="text-sm text-slate-600">
          Everyone at this restaurant is signed out on their next action and can't log in to the POS, kitchen display or admin panel. Their data is kept,
          and you can reactivate them at any time.
        </p>
        <Field label="Reason (optional, shown to you only)">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unpaid renewal" />
        </Field>
      </div>
    </Modal>
  )
}

function AddLogin({ restaurantId, onClose, onSaved }: { restaurantId: number; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [f, setF] = useState({ fullName: '', email: '', password: generatePassword(), userType: 'ADMIN' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => api(`/platform/restaurants/${restaurantId}/users`, { method: 'POST', body: f }),
    onSuccess: () => {
      navigator.clipboard?.writeText(`Email: ${f.email.trim().toLowerCase()}\nPassword: ${f.password}`).catch(() => {})
      toast('Login added. Email and password copied to clipboard.')
      onSaved()
    },
  })
  const valid = f.fullName.trim() && /^\S+@\S+\.\S+$/.test(f.email.trim()) && f.password.length >= 8
  return (
    <Modal
      open
      title="Add login"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} disabled={!valid} onClick={() => save.mutate()}>
            Add login
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Full name">
          <Input value={f.fullName} onChange={set('fullName')} autoFocus />
        </Field>
        <Field label="Email (login)">
          <Input type="email" value={f.email} onChange={set('email')} />
        </Field>
        <Field label="Type">
          <Select value={f.userType} onChange={set('userType')}>
            <option value="ADMIN">Admin (admin panel)</option>
            <option value="WAITER">Waiter (POS)</option>
            <option value="KITCHEN_USER">Kitchen display</option>
          </Select>
        </Field>
        <Field label="Temporary password" hint="At least 8 characters. Copied to your clipboard when you save.">
          <div className="flex gap-2">
            <Input value={f.password} onChange={set('password')} className="font-mono" />
            <Button type="button" variant="secondary" onClick={() => setF({ ...f, password: generatePassword() })} aria-label="Generate a new password">
              <RefreshCw className="size-4" />
            </Button>
          </div>
        </Field>
      </div>
    </Modal>
  )
}

function ResetPassword({ user, onClose }: { user: PlatformUser; onClose: () => void }) {
  const toast = useToast()
  const [password, setPassword] = useState(generatePassword())
  const save = useMutation({ mutationFn: () => api(`/platform/users/${user.id}/password`, { method: 'POST', body: { password } }) })
  return (
    <Modal
      open
      title={`Reset password for ${user.fullName || user.username}`}
      onClose={onClose}
      footer={
        save.isSuccess ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={save.isPending} disabled={password.length < 8} onClick={() => save.mutate()}>
              Set password
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        {save.isSuccess ? (
          <>
            <p className="text-sm text-slate-600">New password for {user.username}:</p>
            <div className="flex gap-2">
              <Input readOnly value={password} className="font-mono" />
              <Button
                variant="secondary"
                onClick={() => {
                  navigator.clipboard.writeText(password)
                  toast('Password copied')
                }}
                aria-label="Copy password"
              >
                <Copy className="size-4" />
              </Button>
            </div>
          </>
        ) : (
          <Field label="New password" hint="At least 8 characters. They should change it after signing in.">
            <div className="flex gap-2">
              <Input value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" />
              <Button type="button" variant="secondary" onClick={() => setPassword(generatePassword())} aria-label="Generate a new password">
                <RefreshCw className="size-4" />
              </Button>
            </div>
          </Field>
        )}
      </div>
    </Modal>
  )
}
