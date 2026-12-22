import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { DateRangePicker, useDateRange, ymd } from '../components/DateRange'
import { useToast } from '../components/toast'

interface StaffStatus { userId: number; name: string; type: string; hasPin: boolean; clockedIn: boolean; since: string | null }
interface ShiftRecord {
  id: number; userId: number; name: string; clockIn: string; clockOut: string | null; minutes: number | null
  terminal: string | null; branchName: string | null; note: string | null; editedBy: string | null; open: boolean; tooLong: boolean
}
interface StaffTotal { userId: number; name: string; type: string; shifts: number; minutes: number; days: number; clockedIn: boolean }
interface Report { totals: StaffTotal[]; records: ShiftRecord[] }

const TYPE_LABEL: Record<string, string> = { WAITER: 'Waiter', KITCHEN_USER: 'Kitchen', ADMIN: 'Admin', SUPER_ADMIN: 'Owner' }

export function hours(min: number | null | undefined) {
  if (min == null) return '—'
  const h = Math.floor(min / 60), m = min % 60
  return h > 0 ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`
}

/** UTC "2026-12-22T03:15:00" → restaurant time for <input type="datetime-local">: "2026-12-22T09:00". */
function toLocalInput(utc: string | null) {
  if (!utc) return ''
  const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z')
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)
  const g = (t: string) => parts.find((p) => p.type === t)?.value
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`
}

export default function Attendance() {
  const qc = useQueryClient()
  const toast = useToast()
  const { start, end, pickerProps } = useDateRange('7d')
  const [userId, setUserId] = useState('')
  const [editing, setEditing] = useState<ShiftRecord | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ShiftRecord | null>(null)
  const [pinFor, setPinFor] = useState<StaffStatus | null>(null)
  const staff = useQuery({ queryKey: ['attendance-staff'], queryFn: () => api<StaffStatus[]>('/attendance/staff') })
  const report = useQuery({
    queryKey: ['attendance', ymd(start), ymd(end), userId],
    queryFn: () => api<Report>('/attendance/records', { query: { from: ymd(start), to: ymd(end), userId } }),
    placeholderData: keepPreviousData,
  })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['attendance'] }); qc.invalidateQueries({ queryKey: ['attendance-staff'] }) }
  const del = useMutation({
    mutationFn: (r: ShiftRecord) => api(`/attendance/records/${r.id}/delete`, { method: 'POST' }),
    onSuccess: () => { refresh(); setDeleting(null); toast('Entry deleted') },
  })
  const noPin = (staff.data ?? []).filter((s) => !s.hasPin)
  const inNow = (staff.data ?? []).filter((s) => s.clockedIn)

  return (
    <>
      <PageHeader title="Attendance" description="Staff clock in and out on any POS tablet with their own 4-digit PIN (⋮ → Clock in / out)."
        actions={<Button onClick={() => setEditing('new')}><Plus className="size-4" /> Add entry</Button>} />

      <Card className="mb-6 p-4">
        <div className="mb-2 text-sm font-semibold text-slate-900">Staff and PINs</div>
        {staff.isLoading ? <Spinner /> : staff.error ? <ErrorBanner error={staff.error} /> : (
          <div className="flex flex-wrap gap-2">
            {(staff.data ?? []).map((s) => (
              <button key={s.userId} type="button" onClick={() => setPinFor(s)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200 hover:bg-slate-50">
                <span className={`size-2 rounded-full ${s.clockedIn ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden />
                <span className="font-medium text-slate-800">{s.name}</span>
                <span className="text-xs text-slate-500">{TYPE_LABEL[s.type] ?? s.type}</span>
                {s.hasPin ? <KeyRound className="size-3.5 text-slate-400" aria-label="PIN set" /> : <Badge tone="amber">No PIN</Badge>}
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">
          {inNow.length > 0 ? `${inNow.length} clocked in now. ` : ''}Tap a name to set or change their PIN.
          {noPin.length > 0 && ` ${noPin.length} without a PIN can't clock in yet.`}
        </p>
      </Card>

      <DateRangePicker {...pickerProps} />
      <div className="mb-4 w-56">
        <Select value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Staff member">
          <option value="">All staff</option>
          {(staff.data ?? []).map((s) => <option key={s.userId} value={s.userId}>{s.name}</option>)}
        </Select>
      </div>

      {report.error && <ErrorBanner error={report.error} onRetry={() => report.refetch()} />}
      {report.isLoading ? <Spinner /> : report.data && (
        <>
          <Card className="mb-6">
            <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Hours</div>
            <Table head={<><Th>Staff</Th><Th className="text-right">Days</Th><Th className="text-right">Shifts</Th><Th className="text-right">Hours worked</Th><Th>Now</Th></>}>
              {report.data.totals.map((t) => (
                <tr key={t.userId}>
                  <Td className="font-medium text-slate-900">{t.name}<div className="text-xs font-normal text-slate-500">{TYPE_LABEL[t.type] ?? t.type}</div></Td>
                  <Td className="text-right tabular-nums">{t.days}</Td>
                  <Td className="text-right tabular-nums">{t.shifts}</Td>
                  <Td className="text-right font-semibold tabular-nums">{hours(t.minutes)}</Td>
                  <Td>{t.clockedIn ? <Badge tone="green">Clocked in</Badge> : <span className="text-slate-400">—</span>}</Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card>
            <div className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Clock in / out</div>
            {report.data.records.length === 0 ? <EmptyState title="Nobody clocked in during these days" /> : (
              <Table head={<><Th>Staff</Th><Th>In</Th><Th>Out</Th><Th className="text-right">Worked</Th><Th>Where</Th><Th className="text-right" /></>}>
                {report.data.records.map((r) => (
                  <tr key={r.id} className={r.tooLong ? 'bg-amber-50/60' : ''}>
                    <Td className="font-medium text-slate-900">{r.name}{r.note && <div className="text-xs font-normal text-slate-500">{r.note}</div>}</Td>
                    <Td className="whitespace-nowrap">{formatUtcDateTime(r.clockIn)}</Td>
                    <Td className="whitespace-nowrap">{r.clockOut ? formatUtcDateTime(r.clockOut) : <Badge tone="green">Still in</Badge>}</Td>
                    <Td className="text-right tabular-nums">
                      {hours(r.minutes)}
                      {r.tooLong && <div className="text-xs text-amber-700">{r.open ? 'Forgot to clock out?' : 'Very long'}</div>}
                    </Td>
                    <Td className="text-sm text-slate-600">{r.terminal === 'ADMIN' ? `Admin panel${r.editedBy ? ` · ${r.editedBy}` : ''}` : (r.terminal ?? '—')}{r.editedBy && r.terminal !== 'ADMIN' && <div className="text-xs text-slate-400">edited by {r.editedBy}</div>}</Td>
                    <Td className="whitespace-nowrap text-right">
                      <Button variant="ghost" aria-label={`Edit ${r.name}'s shift`} onClick={() => setEditing(r)}><Pencil className="size-4" /></Button>
                      <Button variant="ghost" aria-label={`Delete ${r.name}'s shift`} onClick={() => setDeleting(r)}><Trash2 className="size-4 text-red-600" /></Button>
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      )}
      {editing && <RecordModal initial={editing === 'new' ? null : editing} staff={staff.data ?? []} onClose={() => setEditing(null)} onDone={() => { refresh(); setEditing(null); toast('Saved') }} />}
      {pinFor && <PinModal person={pinFor} onClose={() => setPinFor(null)} onDone={(msg) => { refresh(); setPinFor(null); toast(msg) }} />}
      <ConfirmDialog open={!!deleting} title="Delete this shift?" message={deleting ? `${deleting.name}, ${formatUtcDateTime(deleting.clockIn)}` : ''}
        confirmLabel="Delete" danger loading={del.isPending} onConfirm={() => deleting && del.mutate(deleting)} onClose={() => setDeleting(null)} />
    </>
  )
}

function RecordModal({ initial, staff, onClose, onDone }: { initial: ShiftRecord | null; staff: StaffStatus[]; onClose: () => void; onDone: () => void }) {
  const [userId, setUserId] = useState(initial ? String(initial.userId) : '')
  const [clockIn, setClockIn] = useState(toLocalInput(initial?.clockIn ?? null))
  const [clockOut, setClockOut] = useState(toLocalInput(initial?.clockOut ?? null))
  const [note, setNote] = useState(initial?.note ?? '')
  const save = useMutation({
    mutationFn: () => {
      const body = { userId: Number(userId), clockIn, clockOut: clockOut || null, note }
      return initial ? api(`/attendance/records/${initial.id}`, { method: 'PUT', body }) : api('/attendance/records', { method: 'POST', body })
    },
    onSuccess: onDone,
  })
  return (
    <Modal open title={initial ? `Edit ${initial.name}'s shift` : 'Add a shift'} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!userId || !clockIn} onClick={() => save.mutate()}>Save</Button>
    </>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        {!initial && (
          <Field label="Staff member">
            <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">Choose…</option>
              {staff.map((s) => <option key={s.userId} value={s.userId}>{s.name}</option>)}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Clock in"><Input type="datetime-local" value={clockIn} onChange={(e) => setClockIn(e.target.value)} /></Field>
          <Field label="Clock out" hint="Empty = still working"><Input type="datetime-local" value={clockOut} onChange={(e) => setClockOut(e.target.value)} /></Field>
        </div>
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Forgot to clock out" /></Field>
        <p className="text-xs text-slate-500">Nepal time.</p>
      </div>
    </Modal>
  )
}

function PinModal({ person, onClose, onDone }: { person: StaffStatus; onClose: () => void; onDone: (msg: string) => void }) {
  const [pin, setPin] = useState('')
  const save = useMutation({
    mutationFn: () => api(`/attendance/pins/${person.userId}`, { method: 'POST', body: { pin } }),
    onSuccess: () => onDone(`PIN set for ${person.name}`),
  })
  const clear = useMutation({
    mutationFn: () => api(`/attendance/pins/${person.userId}/clear`, { method: 'POST' }),
    onSuccess: () => onDone(`PIN removed for ${person.name}`),
  })
  return (
    <Modal open title={`PIN for ${person.name}`} onClose={onClose} footer={<>
      {person.hasPin && <Button variant="secondary" loading={clear.isPending} onClick={() => clear.mutate()}>Remove PIN</Button>}
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!/^\d{4}$/.test(pin)} onClick={() => save.mutate()}>Save PIN</Button>
    </>}>
      <div className="space-y-3">
        {(save.error || clear.error) && <ErrorBanner error={save.error ?? clear.error} />}
        <Field label="New 4-digit PIN" hint="Tell it to them in person. Avoid 1111 or 1234.">
          <Input inputMode="numeric" maxLength={4} autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} autoFocus />
        </Field>
        {person.hasPin && <p className="text-sm text-slate-500">They already have a PIN. Saving replaces it.</p>}
      </div>
    </Modal>
  )
}
