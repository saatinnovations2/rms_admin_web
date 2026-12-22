import { useMemo, useState } from 'react'
import { Input } from './ui'

export type Preset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom'
export const PRESETS: { id: Preset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'month', label: 'This month' },
  { id: 'custom', label: 'Custom' },
]

export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const atStart = (s: string) => new Date(`${s}T00:00:00`)
const atEnd = (s: string) => new Date(`${s}T23:59:59`)

/** Start and end of the selected range, as local Date objects. */
export function rangeFor(preset: Preset, from: string, to: string): [Date, Date] {
  const today = new Date()
  const t = ymd(today)
  const back = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return ymd(d)
  }
  switch (preset) {
    case 'today':
      return [atStart(t), atEnd(t)]
    case 'yesterday':
      return [atStart(back(1)), atEnd(back(1))]
    case '7d':
      return [atStart(back(6)), atEnd(t)]
    case '30d':
      return [atStart(back(29)), atEnd(t)]
    case 'month':
      return [atStart(ymd(new Date(today.getFullYear(), today.getMonth(), 1))), atEnd(t)]
    case 'custom':
      return [atStart(from), atEnd(to)]
  }
}

export function rangeLabel(start: Date, end: Date) {
  return `${start.toLocaleDateString('en-GB', { dateStyle: 'medium' })} – ${end.toLocaleDateString('en-GB', { dateStyle: 'medium' })}`
}

export function DateRangePicker({
  preset,
  from,
  to,
  onPreset,
  onFrom,
  onTo,
}: {
  preset: Preset
  from: string
  to: string
  onPreset: (p: Preset) => void
  onFrom: (v: string) => void
  onTo: (v: string) => void
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200" role="group" aria-label="Date range">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onPreset(p.id)}
            aria-pressed={preset === p.id}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              preset === p.id ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {preset === 'custom' && (
        <div className="flex items-center gap-2">
          <div className="w-40">
            <Input type="date" value={from} max={to} onChange={(e) => onFrom(e.target.value)} aria-label="From date" />
          </div>
          <span className="text-sm text-slate-500">to</span>
          <div className="w-40">
            <Input type="date" value={to} min={from} onChange={(e) => onTo(e.target.value)} aria-label="To date" />
          </div>
        </div>
      )}
    </div>
  )
}

/** State for a date range picker, defaulting to the last 7 days. */
export function useDateRange(initial: Preset = '7d') {
  const [preset, setPreset] = useState<Preset>(initial)
  const [from, setFrom] = useState(ymd(new Date(Date.now() - 6 * 864e5)))
  const [to, setTo] = useState(ymd(new Date()))
  const [start, end] = useMemo(() => rangeFor(preset, from, to), [preset, from, to])
  return {
    start,
    end,
    valid: start <= end,
    pickerProps: { preset, from, to, onPreset: setPreset, onFrom: setFrom, onTo: setTo },
  }
}
