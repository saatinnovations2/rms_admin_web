import { Minus, Plus, AlertTriangle } from 'lucide-react'
import { Button } from './ui'

/** Local time in the format the POS sends (dd-MM-yyyy HH:mm:ss); the server converts it to UTC. */
export function posNow() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="inline-flex items-center gap-1">
      <Button variant="secondary" className="px-2" aria-label="Less" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" />
      </Button>
      <span className="w-8 text-center font-semibold tabular-nums">{value}</span>
      <Button variant="secondary" className="px-2" aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" />
      </Button>
    </div>
  )
}

/** Seats at a table, counting tables joined to it by a merge. */
export function seatsAt(tables: { tableName: string; capacity: number; joinedTo?: string | null }[], tableName: string): number | null {
  const t = tables.find((x) => x.tableName === tableName)
  if (!t || !t.capacity) return null
  return t.capacity + tables.filter((x) => x.joinedTo === tableName).reduce((s, x) => s + (x.capacity || 0), 0)
}

/** Warns (does not stop) when more guests than seats are put at a table. */
export function CapacityWarning({ guests, seats, table }: { guests: number; seats: number | null; table: string }) {
  if (seats == null || guests <= seats) return null
  return (
    <p role="status" className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
      <AlertTriangle className="size-4 shrink-0" />
      {guests} guests at {table}, which seats {seats}. Add a chair, or merge or move to a bigger table.
    </p>
  )
}
