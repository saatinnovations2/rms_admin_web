import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CheckCheck, Lock, Pencil, Printer, RefreshCw, Trash2, Unlock, Wallet } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { useOrganization } from './Dashboard'
import { dayLabel, fmtDate, fmtDays, fmtHours, STATUS_LABEL, STATUS_TONE, todayNpt, type RunView, type Slip } from '../lib/payroll'

/** One payroll: every staff member's payslip, editable while a draft. */
export default function PayrollRun() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['payroll-run', id], queryFn: () => api<RunView>(`/payroll/runs/${id}`) })
  const [editing, setEditing] = useState<Slip | null>(null)
  const [confirm, setConfirm] = useState<'finalize' | 'reopen' | 'delete' | null>(null)
  const [paying, setPaying] = useState(false)
  const [printSlip, setPrintSlip] = useState<number | 'all' | null>(null)
  const set = (r: RunView) => { qc.setQueryData(['payroll-run', id], r); qc.invalidateQueries({ queryKey: ['payroll-runs'] }) }
  const action = useMutation({
    mutationFn: (what: 'recalculate' | 'finalize' | 'reopen') => api<RunView>(`/payroll/runs/${id}/${what}`, { method: 'POST' }),
    onSuccess: (r, what) => {
      set(r)
      setConfirm(null)
      toast(what === 'recalculate' ? 'Attendance and salaries read again' : what === 'finalize' ? 'Payroll finalised. Advances taken back.' : 'Payroll back to draft')
    },
  })
  const del = useMutation({
    mutationFn: () => api(`/payroll/runs/${id}/delete`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['payroll-runs'] }); toast('Draft payroll deleted'); navigate('/payroll') },
  })

  if (q.isLoading) return <Spinner />
  if (q.error || !q.data) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
  const { run, slips, notInPayroll } = q.data
  const draft = run.status === 'DRAFT'

  if (printSlip != null) {
    const list = printSlip === 'all' ? slips : slips.filter((s) => s.id === printSlip)
    return <PrintSlips title={run.title} from={run.from} to={run.to} slips={list} onBack={() => setPrintSlip(null)} />
  }

  return (
    <>
      <Link to="/payroll" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Payroll
      </Link>
      <PageHeader
        title={run.title}
        description={`${fmtDate(run.from)} – ${fmtDate(run.to)} · ${run.staff} staff${run.createdBy ? ` · made by ${run.createdBy}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[run.status]}>{STATUS_LABEL[run.status]}{run.paidOn ? ` · ${fmtDate(run.paidOn)} · ${run.paymentMode}` : ''}</Badge>
            <Button variant="secondary" onClick={() => setPrintSlip('all')}><Printer className="size-4" /> Print payslips</Button>
            {draft && (
              <>
                <Button variant="secondary" loading={action.isPending && action.variables === 'recalculate'} onClick={() => action.mutate('recalculate')}>
                  <RefreshCw className="size-4" /> Recalculate
                </Button>
                <Button variant="secondary" onClick={() => setConfirm('delete')}><Trash2 className="size-4 text-red-600" /> Delete</Button>
                <Button onClick={() => setConfirm('finalize')}><Lock className="size-4" /> Finalise</Button>
              </>
            )}
            {run.status === 'FINAL' && (
              <>
                <Button variant="secondary" onClick={() => setConfirm('reopen')}><Unlock className="size-4" /> Reopen</Button>
                <Button onClick={() => setPaying(true)}><Wallet className="size-4" /> Mark paid</Button>
              </>
            )}
          </div>
        }
      />
      {action.error && <ErrorBanner error={action.error} />}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Gross pay" value={formatMoney(run.gross)} />
        <Stat label="Advances and deductions" value={formatMoney(run.deductions)} />
        <Stat label="To pay" value={formatMoney(run.net)} strong />
      </div>
      {draft && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          Draft: check each payslip, add leave, bonus or deductions, then <b>Finalise</b>. Added a forgotten shift in Attendance? Press <b>Recalculate</b>.
        </p>
      )}
      {draft && notInPayroll.length > 0 && (
        <p className="mb-3 text-sm text-slate-600">
          Not in this payroll (no salary set): {notInPayroll.join(', ')}. <Link to="/payroll?tab=salaries" className="font-medium text-brand-700 hover:underline">Set salaries</Link>
        </p>
      )}
      <Card>
        <Table head={<>
          <Th>Staff</Th><Th className="text-right">Days</Th><Th className="text-right">Salary</Th><Th className="text-right">Absent cut</Th>
          <Th className="text-right">Overtime</Th><Th className="text-right">Allowance + bonus</Th><Th className="text-right">Gross</Th>
          <Th className="text-right">Advance + other</Th><Th className="text-right">To pay</Th><Th />
        </>}>
          {slips.map((s) => (
            <tr key={s.id}>
              <Td>
                <div className="font-medium text-slate-900">{s.name}</div>
                {s.note && <div className="max-w-48 truncate text-xs text-slate-500">{s.note}</div>}
              </Td>
              <Td className="text-right text-xs leading-5 text-slate-600 tabular-nums">
                <div><b className="text-slate-900">{s.presentDays}</b> present · {s.weeklyOffDays} off</div>
                <div>{s.leaveDays ? `${fmtDays(s.leaveDays)} leave · ` : ''}<span className={s.absentDays > 0 ? 'text-red-700' : ''}>{fmtDays(s.absentDays)} absent</span></div>
              </Td>
              <Td className="text-right tabular-nums">{formatMoney(s.monthlySalary)}</Td>
              <Td className="text-right tabular-nums text-red-700">{s.absentDeduction ? `- ${formatMoney(s.absentDeduction)}` : '—'}</Td>
              <Td className="text-right tabular-nums">{s.overtimeAmount ? <>{formatMoney(s.overtimeAmount)}<div className="text-xs text-slate-500">{fmtHours(s.overtimeMinutes)}</div></> : '—'}</Td>
              <Td className="text-right tabular-nums">{s.allowance + s.bonus ? formatMoney(s.allowance + s.bonus) : '—'}</Td>
              <Td className="text-right tabular-nums">{formatMoney(s.gross)}</Td>
              <Td className="text-right tabular-nums">
                {s.advanceDeduction + s.otherDeduction ? `- ${formatMoney(s.advanceDeduction + s.otherDeduction)}` : '—'}
                {draft && s.outstandingAdvance > s.advanceDeduction + 0.005 && (
                  <div className="text-xs text-amber-700">{formatMoney(s.outstandingAdvance - s.advanceDeduction)} advance left</div>
                )}
              </Td>
              <Td className="text-right font-semibold tabular-nums">{formatMoney(s.net)}</Td>
              <Td className="whitespace-nowrap text-right">
                {draft && <Button variant="ghost" className="px-2" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil className="size-4" /></Button>}
                <Button variant="ghost" className="px-2" aria-label={`Payslip for ${s.name}`} onClick={() => setPrintSlip(s.id)}><Printer className="size-4" /></Button>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      {editing && <EditSlip runId={run.id} slip={editing} onSaved={set} onClose={() => setEditing(null)} />}
      {paying && <PaidModal runId={run.id} total={run.net} onSaved={(r) => { set(r); setPaying(false); toast('Payroll marked paid') }} onClose={() => setPaying(false)} />}
      <ConfirmDialog open={confirm === 'finalize'} title="Finalise this payroll?" confirmLabel="Finalise" loading={action.isPending}
        message={<>Payslips are locked and {formatMoney(run.deductions)} of advances and deductions are taken. You can reopen it until it is marked paid.</>}
        onConfirm={() => action.mutate('finalize')} onClose={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === 'reopen'} title="Reopen this payroll?" confirmLabel="Reopen" loading={action.isPending}
        message="It goes back to draft and the advances taken back are owed again until you finalise it again."
        onConfirm={() => action.mutate('reopen')} onClose={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === 'delete'} title="Delete this draft payroll?" danger confirmLabel="Delete" loading={del.isPending}
        message="Attendance and advances are not changed. You can make the payroll again." onConfirm={() => del.mutate()} onClose={() => setConfirm(null)} />
    </>
  )
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl tabular-nums ${strong ? 'font-bold text-brand-700' : 'font-semibold text-slate-900'}`}>{value}</div>
    </div>
  )
}

function EditSlip({ runId, slip, onSaved, onClose }: { runId: number; slip: Slip; onSaved: (r: RunView) => void; onClose: () => void }) {
  const toast = useToast()
  const [leave, setLeave] = useState(String(slip.leaveDays || ''))
  const [bonus, setBonus] = useState(String(slip.bonus || ''))
  const [advance, setAdvance] = useState(String(slip.advanceDeduction || ''))
  const [other, setOther] = useState(String(slip.otherDeduction || ''))
  const [note, setNote] = useState(slip.note ?? '')
  const save = useMutation({
    mutationFn: () => api<RunView>(`/payroll/runs/${runId}/slips/${slip.id}`, {
      method: 'PUT',
      body: { leaveDays: Number(leave || 0), bonus: Number(bonus || 0), advanceDeduction: Number(advance || 0), otherDeduction: Number(other || 0), note },
    }),
    onSuccess: (r) => { onSaved(r); toast(`${slip.name}'s payslip updated`); onClose() },
  })
  const workdays = slip.periodDays - slip.weeklyOffDays
  return (
    <Modal open title={`Payslip · ${slip.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          {workdays} working days ({slip.periodDays} days less {slip.weeklyOffDays} {dayLabel(slip.weeklyOff)}s off). Present on {slip.presentDays},
          worked {fmtHours(slip.workedMinutes)}. One day is {formatMoney(slip.dayRate)}.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid leave (days)" hint="Not counted as absent. Half days allowed."><Input type="number" min={0} step={0.5} value={leave} onChange={(e) => setLeave(e.target.value)} placeholder="0" /></Field>
          <Field label="Bonus (Rs)"><Input type="number" min={0} value={bonus} onChange={(e) => setBonus(e.target.value)} placeholder="0" /></Field>
          <Field label="Advance taken back (Rs)" hint={slip.outstandingAdvance > 0 ? `Owes ${formatMoney(slip.outstandingAdvance)}` : 'No advance owed'}>
            <Input type="number" min={0} max={slip.outstandingAdvance} value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0" disabled={slip.outstandingAdvance <= 0 && !slip.advanceDeduction} />
          </Field>
          <Field label="Other deduction (Rs)" hint="Breakage, fine… say why in the note"><Input type="number" min={0} value={other} onChange={(e) => setOther(e.target.value)} placeholder="0" /></Field>
        </div>
        <Field label="Note (shown on the payslip)"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

function PaidModal({ runId, total, onSaved, onClose }: { runId: number; total: number; onSaved: (r: RunView) => void; onClose: () => void }) {
  const [paidOn, setPaidOn] = useState(todayNpt)
  const [mode, setMode] = useState('Cash')
  const save = useMutation({
    mutationFn: () => api<RunView>(`/payroll/runs/${runId}/paid`, { method: 'POST', body: { paidOn, paymentMode: mode } }),
    onSuccess: onSaved,
  })
  return (
    <Modal open title="Mark payroll paid" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}><CheckCheck className="size-4" /> Paid {formatMoney(total)}</Button></>}>
      <div className="space-y-3">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid on"><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>
          <Field label="Paid by">
            <Select value={mode} onChange={(e) => setMode(e.target.value)}>
              {['Cash', 'Bank transfer', 'Cheque', 'Mobile wallet'].map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
        </div>
        <p className="text-xs text-slate-500">A paid payroll can't be reopened.</p>
      </div>
    </Modal>
  )
}

/** Printable payslips, one per page. */
function PrintSlips({ title, from, to, slips, onBack }: { title: string; from: string; to: string; slips: Slip[]; onBack: () => void }) {
  const org = useOrganization().data
  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Button variant="secondary" onClick={onBack}><ArrowLeft className="size-4" /> Back</Button>
        <Button onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
      </div>
      <div className="space-y-6 print:space-y-0">
        {slips.map((s) => (
          <div key={s.id} className="mx-auto max-w-xl break-after-page rounded-xl bg-white p-6 text-sm ring-1 ring-slate-200 print:rounded-none print:ring-0">
            <div className="border-b border-slate-200 pb-3 text-center">
              <div className="text-lg font-bold text-slate-900">{org?.name ?? 'Payslip'}</div>
              {org?.address && <div className="text-xs text-slate-500">{org.address}</div>}
              <div className="mt-2 font-semibold">Payslip · {title}</div>
              <div className="text-xs text-slate-500">{fmtDate(from)} – {fmtDate(to)}</div>
            </div>
            <div className="mt-3 flex justify-between">
              <span>Name: <b>{s.name}</b></span>
              <span>Monthly salary: <b>{formatMoney(s.monthlySalary)}</b></span>
            </div>
            <table className="mt-3 w-full text-left">
              <tbody className="divide-y divide-slate-100">
                <Line label={`Days: ${s.periodDays} · off ${s.weeklyOffDays} · present ${s.presentDays} · leave ${fmtDays(s.leaveDays)} · absent ${fmtDays(s.absentDays)}`} />
                <Line label="Salary" value={s.monthlySalary} />
                {s.absentDeduction > 0 && <Line label={`Absent ${fmtDays(s.absentDays)} days × ${formatMoney(s.dayRate)}`} value={-s.absentDeduction} />}
                {s.overtimeAmount > 0 && <Line label={`Overtime ${fmtHours(s.overtimeMinutes)} × ${formatMoney(s.overtimeRate ?? 0)}`} value={s.overtimeAmount} />}
                {s.allowance > 0 && <Line label="Allowance" value={s.allowance} />}
                {s.bonus > 0 && <Line label="Bonus" value={s.bonus} />}
                <Line label="Gross pay" value={s.gross} bold />
                {s.advanceDeduction > 0 && <Line label="Advance taken back" value={-s.advanceDeduction} />}
                {s.otherDeduction > 0 && <Line label="Other deduction" value={-s.otherDeduction} />}
                <Line label="Net pay" value={s.net} bold />
              </tbody>
            </table>
            {s.note && <p className="mt-3 text-xs text-slate-600">Note: {s.note}</p>}
            <div className="mt-10 flex justify-between text-xs text-slate-500">
              <span className="border-t border-slate-400 pt-1">Received by</span>
              <span className="border-t border-slate-400 pt-1">Authorised by</span>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function Line({ label, value, bold }: { label: string; value?: number; bold?: boolean }) {
  return (
    <tr className={bold ? 'font-semibold text-slate-900' : 'text-slate-700'}>
      <td className="py-1.5" colSpan={value == null ? 2 : 1}>{label}</td>
      {value != null && <td className="py-1.5 text-right tabular-nums">{value < 0 ? `- ${formatMoney(-value)}` : formatMoney(value)}</td>}
    </tr>
  )
}
