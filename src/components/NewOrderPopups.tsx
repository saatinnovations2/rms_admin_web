import { useEffect, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, QrCode, X } from 'lucide-react'

/**
 * Short pop-ups in the corner when a new order arrives (from a POS tablet, another admin or a
 * guest's table QR code). Each one disappears after a few seconds; clicking it opens the order.
 * Orders placed from this browser are not announced back to it.
 */

export interface NewOrderEvent {
  kind: 'ORDER' | 'QR'
  orderId?: number
  guestOrderId?: number
  table?: string | null
  orderType?: string | null
  by?: string | null
  terminal?: string | null
  items?: number
  branchName?: string
}

type Popup = NewOrderEvent & { key: number }

const SHOW_MS = 6000
const MAX_SHOWN = 4
let popups: Popup[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Orders this browser created itself (set by the API wrapper), so they don't pop up here. */
export const ownOrderIds = new Set<number>()

export function announceNewOrder(e: NewOrderEvent) {
  if (e.kind === 'ORDER' && e.orderId != null && ownOrderIds.has(e.orderId)) return
  const key = Date.now() + Math.random()
  popups = [...popups, { ...e, key }].slice(-MAX_SHOWN)
  emit()
  setTimeout(() => dismiss(key), SHOW_MS)
}

function dismiss(key: number) {
  const before = popups.length
  popups = popups.filter((p) => p.key !== key)
  if (popups.length !== before) emit()
}

function usePopups() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => popups,
  )
}

function where(p: Popup): string {
  if (p.orderType === 'TAKEAWAY') return 'Takeaway'
  if (p.orderType === 'DELIVERY') return 'Delivery'
  return p.table ? `Table ${p.table}` : 'New order'
}

export default function NewOrderPopups() {
  const shown = usePopups()
  const navigate = useNavigate()
  useEffect(() => () => listeners.clear(), [])
  if (shown.length === 0) return null
  return (
    <div className="pointer-events-none fixed top-4 right-4 z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 print:hidden" aria-live="polite">
      {shown.map((p) => {
        const qr = p.kind === 'QR'
        const details = [qr ? p.by || 'Guest' : p.by, qr ? null : p.terminal, p.items != null ? `${p.items} item${p.items === 1 ? '' : 's'}` : null, p.branchName]
          .filter(Boolean)
          .join(' · ')
        return (
          <div
            key={p.key}
            role="button"
            tabIndex={0}
            onClick={() => {
              dismiss(p.key)
              navigate(qr ? '/guest-orders' : `/orders/${p.orderId}`)
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLElement).click()}
            className="pointer-events-auto flex cursor-pointer items-start gap-3 rounded-xl bg-white p-3 shadow-lg ring-1 ring-slate-200 transition hover:ring-red-300 animate-[popin_.18s_ease-out]"
          >
            <span className={`mt-0.5 rounded-lg p-2 ${qr ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'}`}>
              {qr ? <QrCode className="size-4" /> : <BellRing className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900">
                {qr ? `QR order · ${where(p)}` : `New order · ${where(p)}`}
              </span>
              {details && <span className="block truncate text-xs text-slate-500">{details}</span>}
              <span className="mt-0.5 block text-xs font-medium text-red-600">{qr ? 'Needs confirming · tap to open' : 'Tap to open'}</span>
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation()
                dismiss(p.key)
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
