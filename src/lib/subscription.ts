import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export type SubState = 'ACTIVE' | 'EXPIRING' | 'GRACE' | 'READ_ONLY' | 'NO_PLAN'
export interface SubInvoice {
  id: number; number: string; organizationId: number; restaurant: string; planId: number | null; planName: string
  days: number; amount: number; discount: number; total: number; status: 'DUE' | 'PAID' | 'VOID'; overdue: boolean
  issuedOn: string; dueDate: string | null; automatic: boolean; paidOn: string | null; paymentMethod: string | null
  reference: string | null; periodStart: string | null; periodEnd: string | null; note: string | null
  voidReason: string | null; createdBy: string | null
}
export interface MyStatus {
  state: SubState; planName: string | null; startDate: string | null; endDate: string | null; daysLeft: number | null
  graceEnds: string | null; graceDaysLeft: number | null; openInvoices: SubInvoice[]; amountDue: number
  paymentInstructions: string | null
}

/** The restaurant's own plan status; checked every 10 minutes. */
export function useMySubscription() {
  return useQuery({
    queryKey: ['my-subscription'],
    queryFn: () => api<MyStatus>('/my-subscription'),
    refetchInterval: 10 * 60_000,
    staleTime: 60_000,
  })
}
