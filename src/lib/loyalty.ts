import { useQuery } from '@tanstack/react-query'
import { api } from './api'

/** A restaurant's loyalty rules. */
export interface LoyaltySettings {
  enabled: boolean
  /** Rupees spent to earn 1 point. */
  spendPerPoint: number
  /** Rupees 1 point is worth. */
  pointValue: number
  minRedeemPoints: number
  maxRedeemPercent: number
}

export interface LoyaltyBalance {
  customerId: number
  customerName: string
  points: number
  value: number
  settings: LoyaltySettings
}

export interface LoyaltyEntry {
  id: number
  type: 'EARN' | 'REDEEM' | 'REVERSE' | 'REFUND' | 'ADJUST' | string
  points: number
  balanceAfter: number
  billId: number | null
  billNumber: string | null
  note: string | null
  createdBy: string | null
  createdAt: string
}

export interface LoyaltyLedger {
  customerId: number
  customerName: string
  phone: string | null
  points: number
  value: number
  totalEarned: number
  totalUsed: number
  settings: LoyaltySettings
  entries: LoyaltyEntry[]
}

export const ENTRY_LABEL: Record<string, string> = {
  EARN: 'Earned',
  REDEEM: 'Used on bill',
  REVERSE: 'Taken back (bill voided)',
  REFUND: 'Given back (bill voided)',
  ADJUST: 'Adjusted',
}

export function useLoyaltySettings() {
  return useQuery({ queryKey: ['loyalty-settings'], queryFn: () => api<LoyaltySettings>('/loyalty/settings') })
}

/** "1 point per Rs 100 · 1 point = Rs 1" */
export function describeRate(s: LoyaltySettings): string {
  return `1 point per Rs ${trim(s.spendPerPoint)} spent · 1 point = Rs ${trim(s.pointValue)}`
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

/**
 * Most points usable on a bill of [beforePoints] rupees (total after the normal discount),
 * by the restaurant's rules; 0 if below the minimum.
 */
export function maxRedeemable(balance: number, beforePoints: number, s: LoyaltySettings): number {
  if (!s.enabled || s.pointValue <= 0) return 0
  const byPercent = Math.floor(((beforePoints * s.maxRedeemPercent) / 100) / s.pointValue + 1e-9)
  const max = Math.max(0, Math.min(balance, byPercent))
  return max < s.minRedeemPoints ? 0 : max
}
