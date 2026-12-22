import { Minus, Plus } from 'lucide-react'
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
