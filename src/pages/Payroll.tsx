import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, HandCoins, Pencil, Plus } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Badge, Button, Card, Chip, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { DAYS, dayLabel, fmtDate, STATUS_LABEL, STATUS_TONE, todayNpt, type Advance, type RunSummary, type RunView, type SalaryRow } from '../lib/payroll'

type Tab = 'runs' | 'salaries' | 'advances'
const TYPE_LABEL: Record<string, string> = { WAITER: 'Waiter', KITCHEN_USER: 'Kitchen', ADMIN: 'Admin', SUPER_ADMIN: 'Owner' }

/** Staff pay: monthly payroll from attendance, salary terms and advances. */
export default function Payroll() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'runs'
  const setTab = (t: Tab) => setParams(t === 'runs' ? {} : { tab: t }, { replace: true })
  return (
    <>
      <PageHeader title="Payroll" description="Salaries worked out from attendance: absent days cut, overtime and allowances added, advances taken back." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip selected={tab === 'runs'} onClick={() => setTab('runs')}>Payroll by month</Chip>
        <Chip selected={tab === 'salaries'} onClick={() => setTab('salaries')}>Salaries</Chip>
        <Chip selected={tab === 'advances'} onClick={() => setTab('advances')}>Advances</Chip>
      </div>
      {tab === 'runs' && <Runs />}
      {tab === 'salaries' && <Salaries />}
      {tab === 'advances' && <Advances />}
    </>
  )
}

// ---------------------------------------------------------------- runs

function monthBounds(offset: number) {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0)
  const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { from: f(first), to: f(last), title: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }
}

function Runs() {
  const navigate = useNavigate()
  const runs = useQuery({ queryKey: ['payroll-runs'], queryFn: () => api<RunSummary[]>('/payroll/runs') })
  const [creating, setCreating] = useState(false)
  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button onClick={() => setCreating(true)}><Plus className="size-4" /> New payroll</Button>
      </div>
      <Card>
        {runs.isLoading ? <Spinner /> : runs.error ? <div className="p-4"><ErrorBanner error={runs.error} onRetry={() => runs.refetch()} /></div>
          : (runs.data ?? []).length === 0 ? (
            <EmptyState title="No payroll yet">Set salaries first, then make a payroll for a month.</EmptyState>
          ) : (
            <Table head={<><Th>Period</Th><Th>Status</Th><Th className="text-right">Staff</Th><Th className="text-right">Gross</Th><Th className="text-right">Deductions</Th><Th className="text-right">To pay</Th></>}>
              {(runs.data ?? []).map((r) => (
                <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/payroll/${r.id}`)}>
                  <Td>
                    <Link to={`/payroll/${r.id}`} className="font-medium text-slate-900 hover:underline" onClick={(e) => e.stopPropagation()}>{r.title}</Link>
                    <div className="text-xs text-slate-500">{fmtDate(r.from)} – {fmtDate(r.to)}</div>
                  </Td>
                  <Td>
                    <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                    {r.paidOn && <div className="mt-0.5 text-xs text-slate-500">{fmtDate(r.paidOn)} · {r.paymentMode}</div>}
                  </Td>
                  <Td className="text-right tabular-nums">{r.staff}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(r.gross)}</Td>
                  <Td className="text-right tabular-nums">{r.deductions ? formatMoney(r.deductions) : '—'}</Td>
                  <Td className="text-right font-semibold tabular-nums">{formatMoney(r.net)}</Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
      {creating && <NewRunModal onClose={() => setCreating(false)} />}
    </>
  )
}

function NewRunModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const prev = monthBounds(-1)
  const [title, setTitle] = useState(prev.title)
  const [from, setFrom] = useState(prev.from)
  const [to, setTo] = useState(prev.to)
  const pick = (offset: number) => { const m = monthBounds(offset); setTitle(m.title); setFrom(m.from); setTo(m.to) }
  const save = useMutation({
    mutationFn: () => api<RunView>('/payroll/runs', { method: 'POST', body: { title, from, to } }),
    onSuccess: (r) => { toast(`Payroll ${r.run.title} made for ${r.run.staff} staff`); navigate(`/payroll/${r.run.id}`) },
  })
  return (
    <Modal open title="New payroll" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Make payroll</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="flex flex-wrap gap-2">
          <Chip selected={from === monthBounds(-1).from} onClick={() => pick(-1)}>Last month</Chip>
          <Chip selected={from === monthBounds(0).from} onClick={() => pick(0)}>This month</Chip>
        </div>
        <Field label="Name"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Poush 2083" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <p className="text-xs text-slate-500">
          Paying by Nepali month? Enter its first and last day here (in AD) and name it, e.g. "Poush 2083". Each payslip pays a
          full month's salary, less absent days at salary ÷ days in this period.
        </p>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- salaries

function Salaries() {
  const rows = useQuery({ queryKey: ['payroll-salaries'], queryFn: () => api<SalaryRow[]>('/payroll/salaries') })
  const [editing, setEditing] = useState<SalaryRow | null>(null)
  return (
    <>
      <Card>
        {rows.isLoading ? <Spinner /> : rows.error ? <div className="p-4"><ErrorBanner error={rows.error} onRetry={() => rows.refetch()} /></div> : (
          <Table head={<><Th>Staff</Th><Th className="text-right">Monthly salary</Th><Th className="text-right">Allowance</Th><Th>Day off</Th><Th className="text-right">Overtime</Th><Th className="text-right">Advance owed</Th><Th /></>}>
            {(rows.data ?? []).map((s) => (
              <tr key={s.userId}>
                <Td>
                  <div className="font-medium text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-500">{TYPE_LABEL[s.type ?? ''] ?? s.type}{!s.inPayroll && s.monthlySalary != null ? ' · left out of payroll' : ''}</div>
                </Td>
                <Td className="text-right tabular-nums">{s.monthlySalary != null ? formatMoney(s.monthlySalary) : <span className="text-slate-400">Not set</span>}</Td>
                <Td className="text-right tabular-nums">{s.allowance ? formatMoney(s.allowance) : '—'}</Td>
                <Td>{s.monthlySalary != null ? dayLabel(s.weeklyOff) : '—'}</Td>
                <Td className="text-right tabular-nums">{s.overtimeRate ? `${formatMoney(s.overtimeRate)}/h after ${s.dailyHours} h` : '—'}</Td>
                <Td className={`text-right tabular-nums ${s.outstandingAdvance > 0 ? 'text-amber-700' : 'text-slate-400'}`}>{s.outstandingAdvance > 0 ? formatMoney(s.outstandingAdvance) : '—'}</Td>
                <Td className="text-right">
                  <Button variant="secondary" onClick={() => setEditing(s)}><Pencil className="size-4" /> {s.monthlySalary != null ? 'Edit' : 'Set salary'}</Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">
        A day with a clock-in counts as present. The weekly day off and leave you enter on the payslip are not absent. Overtime is time
        clocked beyond the normal hours on a day.
      </p>
      {editing && <SalaryModal row={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function SalaryModal({ row, onClose }: { row: SalaryRow; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [salary, setSalary] = useState(row.monthlySalary != null ? String(row.monthlySalary) : '')
  const [allowance, setAllowance] = useState(row.allowance ? String(row.allowance) : '')
  const [off, setOff] = useState(row.weeklyOff ?? (row.monthlySalary == null ? 'SATURDAY' : ''))
  const [hours, setHours] = useState(String(row.dailyHours || 8))
  const [ot, setOt] = useState(row.overtimeRate ? String(row.overtimeRate) : '')
  const [active, setActive] = useState(row.monthlySalary == null || row.inPayroll)
  const save = useMutation({
    mutationFn: () => api(`/payroll/salaries/${row.userId}`, {
      method: 'PUT',
      body: { monthlySalary: Number(salary), allowance: Number(allowance || 0), weeklyOff: off || null, dailyHours: Number(hours || 8), overtimeRate: ot ? Number(ot) : null, active },
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['payroll-salaries'] }); toast(`Salary saved for ${row.name}`); onClose() },
  })
  return (
    <Modal open title={`Salary · ${row.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={salary === ''} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Monthly salary (Rs)"><Input type="number" min={0} value={salary} onChange={(e) => setSalary(e.target.value)} autoFocus /></Field>
          <Field label="Monthly allowance (Rs)" hint="Food, transport…"><Input type="number" min={0} value={allowance} onChange={(e) => setAllowance(e.target.value)} placeholder="0" /></Field>
          <Field label="Weekly day off">
            <Select value={off} onChange={(e) => setOff(e.target.value)}>
              <option value="">None</option>
              {DAYS.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
            </Select>
          </Field>
          <Field label="Normal hours a day"><Input type="number" min={1} max={24} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
          <Field label="Overtime pay (Rs an hour)" hint="Leave empty if overtime isn't paid"><Input type="number" min={0} value={ot} onChange={(e) => setOt(e.target.value)} placeholder="Not paid" /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 rounded border-slate-300" />
          Include in payroll
        </label>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- advances

function Advances() {
  const qc = useQueryClient()
  const toast = useToast()
  const [userId, setUserId] = useState('')
  const staff = useQuery({ queryKey: ['payroll-salaries'], queryFn: () => api<SalaryRow[]>('/payroll/salaries') })
  const list = useQuery({ queryKey: ['payroll-advances', userId], queryFn: () => api<Advance[]>('/payroll/advances', { query: { userId } }) })
  const [giving, setGiving] = useState(false)
  const [voiding, setVoiding] = useState<Advance | null>(null)
  const voidIt = useMutation({
    mutationFn: (a: Advance) => api(`/payroll/advances/${a.id}/void`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['payroll-advances'] }); qc.invalidateQueries({ queryKey: ['payroll-salaries'] }); setVoiding(null); toast('Advance cancelled') },
  })
  const owed = (list.data ?? []).filter((a) => !a.isVoid).reduce((s, a) => s + a.outstanding, 0)
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="w-52">
          <Select value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Staff">
            <option value="">All staff</option>
            {(staff.data ?? []).map((s) => <option key={s.userId} value={s.userId}>{s.name}</option>)}
          </Select>
        </div>
        <div className="flex items-center gap-3">
          {owed > 0 && <span className="text-sm text-slate-600">Still owed: <b className="tabular-nums">{formatMoney(owed)}</b></span>}
          <Button onClick={() => setGiving(true)}><HandCoins className="size-4" /> Give advance</Button>
        </div>
      </div>
      {voidIt.error && <ErrorBanner error={voidIt.error} />}
      <Card>
        {list.isLoading ? <Spinner /> : list.error ? <div className="p-4"><ErrorBanner error={list.error} onRetry={() => list.refetch()} /></div>
          : (list.data ?? []).length === 0 ? <EmptyState title="No advances">Advances are taken back from the next payroll automatically.</EmptyState> : (
            <Table head={<><Th>Date</Th><Th>Staff</Th><Th className="text-right">Amount</Th><Th className="text-right">Taken back</Th><Th className="text-right">Still owed</Th><Th>Note</Th><Th /></>}>
              {(list.data ?? []).map((a) => (
                <tr key={a.id} className={a.isVoid ? 'text-slate-400 line-through' : ''}>
                  <Td className="whitespace-nowrap">{fmtDate(a.givenOn)}</Td>
                  <Td className="font-medium">{a.name}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(a.amount)}</Td>
                  <Td className="text-right tabular-nums">{a.recovered ? formatMoney(a.recovered) : '—'}</Td>
                  <Td className="text-right font-semibold tabular-nums">{a.isVoid ? 'Cancelled' : a.outstanding > 0 ? formatMoney(a.outstanding) : 'Paid back'}</Td>
                  <Td className="text-slate-500">{a.note ?? ''}{a.createdBy ? <div className="text-xs">by {a.createdBy}</div> : null}</Td>
                  <Td className="text-right">
                    {!a.isVoid && a.recovered === 0 && (
                      <Button variant="ghost" className="px-2" aria-label="Cancel advance" onClick={() => setVoiding(a)}><Ban className="size-4 text-red-600" /></Button>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
      {giving && <AdvanceModal staff={staff.data ?? []} defaultUser={userId} onClose={() => setGiving(false)} />}
      <ConfirmDialog open={!!voiding} title="Cancel this advance?" danger confirmLabel="Cancel advance" loading={voidIt.isPending}
        message={voiding && <>The {formatMoney(voiding.amount)} advance to {voiding.name} will not be taken back from salary.</>}
        onConfirm={() => voiding && voidIt.mutate(voiding)} onClose={() => setVoiding(null)} />
    </>
  )
}

function AdvanceModal({ staff, defaultUser, onClose }: { staff: SalaryRow[]; defaultUser: string; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [userId, setUserId] = useState(defaultUser)
  const [amount, setAmount] = useState('')
  const [givenOn, setGivenOn] = useState(todayNpt)
  const [note, setNote] = useState('')
  const save = useMutation({
    mutationFn: () => api<Advance>('/payroll/advances', { method: 'POST', body: { userId: Number(userId), amount: Number(amount), givenOn, note } }),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ['payroll-advances'] })
      qc.invalidateQueries({ queryKey: ['payroll-salaries'] })
      toast(`Advance of ${formatMoney(a.amount)} to ${a.name} saved`)
      onClose()
    },
  })
  return (
    <Modal open title="Give advance" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!userId || !amount} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Staff">
          <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Choose…</option>
            {staff.map((s) => <option key={s.userId} value={s.userId}>{s.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (Rs)"><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Date"><Input type="date" value={givenOn} onChange={(e) => setGivenOn(e.target.value)} /></Field>
        </div>
        <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Dashain" /></Field>
        <p className="text-xs text-slate-500">It is taken back from this person's next payroll. You can change how much on the payslip.</p>
      </div>
    </Modal>
  )
}
