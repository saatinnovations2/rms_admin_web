import { Badge } from '../components/ui'
import type { RestaurantStatus } from './types'

const STATUS: Record<RestaurantStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'slate' }> = {
  ACTIVE: { label: 'Active', tone: 'green' },
  EXPIRING: { label: 'Expiring soon', tone: 'amber' },
  EXPIRED: { label: 'Expired', tone: 'red' },
  SUSPENDED: { label: 'Suspended', tone: 'red' },
  NO_PLAN: { label: 'No plan', tone: 'slate' },
}

export function StatusBadge({ status }: { status: RestaurantStatus }) {
  const s = STATUS[status] ?? STATUS.NO_PLAN
  return <Badge tone={s.tone}>{s.label}</Badge>
}

export const USER_TYPE_LABEL: Record<string, string> = {
  ADMIN: 'Admin',
  WAITER: 'Waiter (POS)',
  KITCHEN_USER: 'Kitchen display',
  SUPER_ADMIN: 'Super admin',
}

export function formatDate(utc: string | null | undefined) {
  if (!utc) return '—'
  const d = new Date(/[zZ]$/.test(utc) ? utc : utc + 'Z')
  return Number.isNaN(d.getTime()) ? utc : d.toLocaleDateString('en-GB', { dateStyle: 'medium' })
}

export const limitText = (v: number | null) => (v == null ? 'Unlimited' : String(v))

/** "3 of 5" usage with a small bar; turns red when at or over the limit. */
export function Usage({ label, used, max }: { label: string; used: number; max: number | null }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0
  const full = max != null && used >= max
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-slate-600">{label}</span>
        <span className={`tabular-nums ${full ? 'font-semibold text-red-700' : 'text-slate-900'}`}>
          {used} {max != null ? `of ${max}` : <span className="text-slate-400">(unlimited)</span>}
        </span>
      </div>
      {max != null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${full ? 'bg-red-500' : 'bg-slate-700'}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}

/** A readable random password for new logins. */
export function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}
