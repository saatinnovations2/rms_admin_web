import { useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownToLine, ArrowUpFromLine, Lock, Unlock } from 'lucide-react'
import { api } from '../lib/api'
import { NOTES, type CashCurrent, type CashSession } from '../lib/cash'
import { formatMoney, formatUtcDateTime } from '../lib/format'
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { DateRangePicker, useDateRange, ymd } from '../components/DateRange'
import { useToast } from '../components/toast'
import { useBranches } from './Branches'
import { useBranchScope } from '../lib/branchScope'

/** Cash drawer shifts of every terminal, and the admin panel's own drawer (T1). */
export default function CashDrawer() {
  const branches = useBranches().data ?? []
  const [branchId, setBranchId] = useBranchScope() // '' = all branches; shared with the bar at the top
  const myBranch = Number(branchId) || branches[0]?.id
  const { start, end, pickerProps } = useDateRange('7d')
  const [selected, setSelected] = useState<CashSession | null>(null)
  const list = useQuery({
    queryKey: ['cash-sessions', branchId, ymd(start), ymd(end)],
    queryFn: () => api<CashSession[]>('/cash/sessions', { query: { branchId, from: ymd(start), to: ymd(end) } }),
    placeholderData: keepPreviousData,
  })
  const rows = list.data ?? []
  const closed = rows.filter((s) => s.status === 'CLOSED')
  const short = closed.reduce((t, s) => t + Math.min(0, s.difference ?? 0), 0)
  const over = closed.reduce((t, s) => t + Math.max(0, s.difference ?? 0), 0)

  return (
    <>
      <PageHeader
        title="Cash drawer"
        description="Each terminal opens its drawer with a float and closes it by counting the cash. Shortages and extra cash show here."
      />
      {myBranch && <MyDrawer branchId={myBranch} />}
      <DateRangePicker {...pickerProps} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {branches.length > 1 && (
          <div className="w-44">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>
        )}
        {closed.length > 0 && (
          <span className="text-sm text-slate-600">
            {closed.length} closed shift{closed.length === 1 ? '' : 's'}
            {short < -0.004 && <> · short <b className="text-red-700">{formatMoney(-short)}</b></>}
            {over > 0.004 && <> · over <b className="text-emerald-700">{formatMoney(over)}</b></>}
          </span>
        )}
      </div>
      <Card>
        {list.isLoading ? <Spinner /> : list.error ? (
          <div className="p-4"><ErrorBanner error={list.error} onRetry={() => list.refetch()} /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="No drawer shifts in this period">Devices open their drawer from the POS menu (⋮ → Cash drawer).</EmptyState>
        ) : (
          <Table head={<>
            <Th>Terminal</Th><Th>Opened</Th><Th>Closed</Th>
            <Th className="text-right">Float</Th><Th className="text-right">Cash sales</Th><Th className="text-right">In / out</Th>
            <Th className="text-right">Expected</Th><Th className="text-right">Counted</Th>
          </>}>
            {rows.map((s) => (
              <tr key={s.id} className="cursor-pointer hover:bg-slate-50/60" onClick={() => setSelected(s)}>
                <Td>
                  <span className="font-semibold text-slate-900">{s.terminal}</span>
                  {branches.length > 1 && <div className="text-xs text-slate-500">{s.branchName}</div>}
                </Td>
                <Td className="whitespace-nowrap">{formatUtcDateTime(s.openedAt)}<div className="text-xs text-slate-500">{s.openedBy}</div></Td>
                <Td className="whitespace-nowrap">
                  {s.status === 'OPEN' ? <Badge tone="amber">Open now</Badge> : <>{formatUtcDateTime(s.closedAt!)}<div className="text-xs text-slate-500">{s.closedBy}</div></>}
                </Td>
                <Td className="text-right tabular-nums">{formatMoney(s.openingFloat)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(s.cashSales)}<div className="text-xs text-slate-500">{s.cashBills} bills</div></Td>
                <Td className="whitespace-nowrap text-right tabular-nums text-slate-600">+{formatMoney(s.cashIn)}<div>−{formatMoney(s.cashOut)}</div></Td>
                <Td className="text-right font-medium tabular-nums">{formatMoney(s.expectedCash)}</Td>
                <Td className="whitespace-nowrap text-right tabular-nums">
                  {s.countedCash == null ? '—' : formatMoney(s.countedCash)}
                  {s.countedCash != null && <div className="text-xs"><Difference value={s.difference} /></div>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {selected && <ShiftModal id={selected.id} onClose={() => setSelected(null)} />}
    </>
  )
}

export function Difference({ value }: { value: number | null }) {
  if (value == null) return <span className="text-slate-400">—</span>
  if (Math.abs(value) < 0.005) return <Badge tone="green">Exact</Badge>
  return value < 0
    ? <span className="font-semibold tabular-nums text-red-700">Short {formatMoney(-value)}</span>
    : <span className="font-semibold tabular-nums text-emerald-700">Over {formatMoney(value)}</span>
}

/** The admin panel's own drawer (terminal T1). */
function MyDrawer({ branchId }: { branchId: number }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [modal, setModal] = useState<'open' | 'IN' | 'OUT' | 'close' | null>(null)
  const cur = useQuery({ queryKey: ['cash-current', branchId], queryFn: () => api<CashCurrent>('/cash/current', { query: { branchId } }) })
  const refresh = (msg: string) => {
    qc.invalidateQueries({ queryKey: ['cash-current'] })
    qc.invalidateQueries({ queryKey: ['cash-sessions'] })
    toast(msg)
    setModal(null)
  }
  if (cur.isLoading) return null
  if (cur.error) return <div className="mb-4"><ErrorBanner error={cur.error} onRetry={() => cur.refetch()} /></div>
  const s = cur.data?.session
  return (
    <Card className="mb-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-900">Admin panel drawer (terminal T1)</div>
          <div className="text-sm text-slate-500">
            {s ? <>Open since {formatUtcDateTime(s.openedAt)} by {s.openedBy ?? '—'}</> : 'Closed. Open it if bills made here are paid in cash.'}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {s ? (
            <>
              <Button variant="secondary" onClick={() => setModal('IN')}><ArrowDownToLine className="size-4" /> Cash in</Button>
              <Button variant="secondary" onClick={() => setModal('OUT')}><ArrowUpFromLine className="size-4" /> Cash out</Button>
              <Button onClick={() => setModal('close')}><Lock className="size-4" /> Close drawer</Button>
            </>
          ) : (
            <Button onClick={() => setModal('open')}><Unlock className="size-4" /> Open drawer</Button>
          )}
        </div>
      </div>
      {s && (
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <Figure label="Opening float" value={s.openingFloat} />
          <Figure label={`Cash sales (${s.cashBills})`} value={s.cashSales} />
          <Figure label="Cash in" value={s.cashIn} />
          <Figure label="Cash out" value={s.cashOut} />
          <Figure label="Should be in drawer" value={s.expectedCash} strong />
        </div>
      )}
      {modal === 'open' && <OpenModal branchId={branchId} onClose={() => setModal(null)} onDone={() => refresh('Drawer opened')} />}
      {(modal === 'IN' || modal === 'OUT') && s && (
        <MovementModal session={s} type={modal} onClose={() => setModal(null)} onDone={(amt) => refresh(`${modal === 'IN' ? 'Cash in' : 'Cash out'} ${formatMoney(amt)} recorded`)} />
      )}
      {modal === 'close' && s && <CloseModal session={s} onClose={() => setModal(null)} onDone={(r) => refresh(r.difference && Math.abs(r.difference) > 0.004 ? `Drawer closed · ${r.difference < 0 ? 'short' : 'over'} ${formatMoney(Math.abs(r.difference))}` : 'Drawer closed · cash matches')} />}
    </Card>
  )
}

function Figure({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`rounded-lg p-3 ${strong ? 'bg-brand-50' : 'bg-slate-50'}`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-0.5 tabular-nums ${strong ? 'text-lg font-semibold text-brand-800' : 'font-medium text-slate-900'}`}>{formatMoney(value)}</div>
    </div>
  )
}

function OpenModal({ branchId, onClose, onDone }: { branchId: number; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const v = Number(amount)
  const save = useMutation({
    mutationFn: () => api('/cash/open', { method: 'POST', body: { branchId, openingFloat: v, note } }),
    onSuccess: onDone,
  })
  return (
    <Modal open title="Open the T1 drawer" onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={amount === '' || !(v >= 0)} onClick={() => save.mutate()}>Open drawer</Button>
    </>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Cash in the drawer now (Rs)" hint="The change float. 0 if it's empty.">
          <Input type="number" min="0" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

const IN_REASONS = ['Change from bank', 'Owner added cash']
const OUT_REASONS = ['Vegetables / market', 'Gas', 'Staff advance', 'Paid to owner', 'Bank deposit']

export function MovementModal({ session, type, onClose, onDone }: { session: CashSession; type: 'IN' | 'OUT'; onClose: () => void; onDone: (amount: number) => void }) {
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const v = Number(amount)
  const bad = !(v > 0) ? 'Enter the amount'
    : type === 'OUT' && v > session.expectedCash + 0.004 ? `The drawer should only hold ${formatMoney(session.expectedCash)}`
    : !reason.trim() ? 'Write what it is for' : null
  const save = useMutation({
    mutationFn: () => api(`/cash/${session.id}/movements`, { method: 'POST', body: { type, amount: v, reason: reason.trim() } }),
    onSuccess: () => onDone(v),
  })
  return (
    <Modal open title={type === 'IN' ? 'Put cash into the drawer' : 'Take cash out of the drawer'} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!!bad} onClick={() => save.mutate()}>{type === 'IN' ? 'Cash in' : 'Cash out'}{v > 0 ? ` ${formatMoney(v)}` : ''}</Button>
    </>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Amount (Rs)"><Input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>
        <Field label="What for">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === 'IN' ? 'e.g. Change from bank' : 'e.g. Vegetables'} />
        </Field>
        <div className="flex flex-wrap gap-2">
          {(type === 'IN' ? IN_REASONS : OUT_REASONS).map((r) => (
            <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:bg-slate-200">{r}</button>
          ))}
        </div>
        {amount !== '' && bad && <p className="text-sm text-red-700">{bad}</p>}
      </div>
    </Modal>
  )
}

/** Count the notes, see the difference, close. Also used to close a tablet's drawer from here. */
export function CloseModal({ session, onClose, onDone }: { session: CashSession; onClose: () => void; onDone: (s: CashSession) => void }) {
  const [counts, setCounts] = useState<Record<number, string>>({})
  const [note, setNote] = useState('')
  const counted = useMemo(() => NOTES.reduce((t, n) => t + n * (Math.max(0, Math.floor(Number(counts[n]) || 0))), 0), [counts])
  const diff = Math.round((counted - session.expectedCash) * 100) / 100
  const save = useMutation({
    mutationFn: () => api<CashSession>(`/cash/${session.id}/close`, {
      method: 'POST',
      body: {
        denominations: Object.fromEntries(NOTES.map((n) => [String(n), Math.max(0, Math.floor(Number(counts[n]) || 0))]).filter(([, c]) => (c as number) > 0)),
        countedCash: counted,
        note,
      },
    }),
    onSuccess: onDone,
  })
  return (
    <Modal open title={`Close the ${session.terminal} drawer`} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} onClick={() => save.mutate()}><Lock className="size-4" /> Close with {formatMoney(counted)}</Button>
    </>}>
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <p className="text-sm text-slate-600">Count the cash in the drawer: how many of each note.</p>
        <div className="grid grid-cols-3 gap-2">
          {NOTES.map((n) => (
            <label key={n} className="flex items-center gap-2 rounded-lg px-2 py-1.5 ring-1 ring-slate-200">
              <span className="w-12 text-right text-sm font-semibold text-slate-700">{n}</span>
              <span className="text-slate-400">×</span>
              <input
                type="number" min="0" step="1" inputMode="numeric" aria-label={`Notes of Rs ${n}`}
                value={counts[n] ?? ''} onChange={(e) => setCounts((c) => ({ ...c, [n]: e.target.value }))}
                className="w-full min-w-0 rounded border-0 bg-transparent p-1 text-right tabular-nums focus:ring-2 focus:ring-brand-500"
                placeholder="0"
              />
            </label>
          ))}
        </div>
        <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
          <Line label="Should be in drawer" value={formatMoney(session.expectedCash)} />
          <Line label="Counted" value={formatMoney(counted)} />
          <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
            <span>Difference</span><Difference value={diff} />
          </div>
        </div>
        <Field label="Note (optional)" hint={Math.abs(diff) > 0.004 ? 'Write why the cash is different, if known.' : undefined}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-slate-600"><span>{label}</span><span className="tabular-nums">{value}</span></div>
}

function ShiftModal({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [closing, setClosing] = useState(false)
  const q = useQuery({ queryKey: ['cash-session', id], queryFn: () => api<CashSession>(`/cash/sessions/${id}`) })
  const s = q.data
  return (
    <Modal open title={s ? `${s.terminal} drawer · ${formatUtcDateTime(s.openedAt)}` : 'Drawer shift'} onClose={onClose} footer={
      s?.status === 'OPEN' ? <>
        <Button variant="secondary" onClick={onClose}>Close window</Button>
        <Button onClick={() => setClosing(true)}><Lock className="size-4" /> Close this drawer</Button>
      </> : <Button variant="secondary" onClick={onClose}>Done</Button>
    }>
      {q.isLoading || !s ? <Spinner /> : (
        <div className="space-y-4 text-sm">
          {s.status === 'OPEN' && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
              Still open. Normally the POS device closes it; close it here only if the device can't (e.g. it broke).
            </p>
          )}
          <div className="space-y-1 rounded-lg bg-slate-50 p-3">
            <Line label={`Opening float (by ${s.openedBy ?? '—'})`} value={formatMoney(s.openingFloat)} />
            <Line label={`Cash sales · ${s.cashBills} bills`} value={`+ ${formatMoney(s.cashSales)}`} />
            <Line label="Cash in" value={`+ ${formatMoney(s.cashIn)}`} />
            <Line label="Cash out" value={`− ${formatMoney(s.cashOut)}`} />
            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-slate-900"><span>Should be in drawer</span><span className="tabular-nums">{formatMoney(s.expectedCash)}</span></div>
            {s.countedCash != null && <>
              <Line label={`Counted (by ${s.closedBy ?? '—'})`} value={formatMoney(s.countedCash)} />
              <div className="flex justify-between font-semibold"><span>Difference</span><Difference value={s.difference} /></div>
            </>}
          </div>
          {s.denominations && (
            <div>
              <div className="mb-1 font-medium text-slate-700">Notes counted</div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(s.denominations).sort((a, b) => Number(b[0]) - Number(a[0])).map(([n, c]) => <Badge key={n} tone="slate">Rs {n} × {c}</Badge>)}
              </div>
            </div>
          )}
          {s.salesByMode.length > 0 && (
            <div>
              <div className="mb-1 font-medium text-slate-700">All sales on {s.terminal} in this shift</div>
              {s.salesByMode.map((m) => <Line key={m.mode} label={`${m.mode} · ${m.bills} bills`} value={formatMoney(m.amount)} />)}
            </div>
          )}
          <div>
            <div className="mb-1 font-medium text-slate-700">Cash in and out</div>
            {s.movements.length === 0 ? <p className="text-slate-500">None</p> : s.movements.map((m) => (
              <div key={m.id} className="flex justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0">
                <span><b className={m.type === 'IN' ? 'text-emerald-700' : 'text-red-700'}>{m.type === 'IN' ? 'In' : 'Out'}</b> · {m.reason}
                  <span className="block text-xs text-slate-500">{formatUtcDateTime(m.at)} · {m.by}</span></span>
                <span className="tabular-nums">{m.type === 'IN' ? '+' : '−'} {formatMoney(m.amount)}</span>
              </div>
            ))}
          </div>
          {(s.openingNote || s.closingNote) && (
            <div className="text-slate-600">{s.openingNote && <p>Opening note: {s.openingNote}</p>}{s.closingNote && <p>Closing note: {s.closingNote}</p>}</div>
          )}
        </div>
      )}
      {closing && s && (
        <CloseModal session={s} onClose={() => setClosing(false)} onDone={() => {
          qc.invalidateQueries({ queryKey: ['cash-sessions'] }); qc.invalidateQueries({ queryKey: ['cash-session', id] })
          setClosing(false); toast(`${s.terminal} drawer closed`)
        }} />
      )}
    </Modal>
  )
}
