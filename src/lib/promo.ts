import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const
export const DAY_LABEL: Record<string, string> = { MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun' }

export interface HappyHour {
  id: number
  name: string
  branchId: number | null
  branchName: string | null
  days: string[]
  startTime: string // "16:00"
  endTime: string
  percent: number
  scope: 'ALL' | 'GROUPS' | 'PRODUCTS'
  groups: string[]
  productIds: number[]
  active: boolean
  runningNow: boolean
}

export interface ComboLine { productId: number; name: string; type: string; quantity: number; price: number }
export interface Combo {
  productId: number
  name: string
  group: string
  type: string
  price: number
  active: boolean
  items: ComboLine[]
  contents: string
  itemsValue: number
}

/** Day ("MON") and minutes since midnight in restaurant time (Nepal), whatever the browser's zone. */
function restaurantNow(at: Date = new Date()): { day: string; yesterday: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kathmandu', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(at)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const day = get('weekday').slice(0, 3).toUpperCase()
  const i = DAYS.indexOf(day as (typeof DAYS)[number])
  return { day, yesterday: DAYS[(i + 6) % 7], minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** Same rule as the server: an end before the start runs past midnight. */
export function isRunning(h: HappyHour, at: Date = new Date()): boolean {
  if (!h.active) return false
  const { day, yesterday, minutes } = restaurantNow(at)
  const s = mins(h.startTime), e = mins(h.endTime)
  if (s <= e) return h.days.includes(day) && minutes >= s && minutes < e
  return (h.days.includes(day) && minutes >= s) || (h.days.includes(yesterday) && minutes < e)
}

function covers(h: HappyHour, p: { id: number; productGroup: string }) {
  if (h.scope === 'GROUPS') return h.groups.some((g) => g.toLowerCase() === p.productGroup.trim().toLowerCase())
  if (h.scope === 'PRODUCTS') return h.productIds.includes(p.id)
  return true
}

export function useHappyHours() {
  return useQuery({ queryKey: ['happy-hours'], queryFn: () => api<HappyHour[]>('/happy-hours'), refetchInterval: 60_000 })
}

export function useCombos() {
  return useQuery({ queryKey: ['combos'], queryFn: () => api<Combo[]>('/combos') })
}

/** Price right now (happy hour applied), as the POS and the table QR menu work it out. */
export function usePricing(branchId?: number | null) {
  const hh = useHappyHours()
  const rules = hh.data ?? []
  return {
    price(p: { id: number; price: number; productGroup: string }): number {
      let best = 0
      for (const h of rules) {
        if (h.branchId != null && branchId != null && h.branchId !== branchId) continue
        if (!isRunning(h) || !covers(h, p)) continue
        best = Math.max(best, h.percent)
      }
      return best > 0 ? Math.round(p.price * (100 - best)) / 100 : p.price
    },
  }
}
