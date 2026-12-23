export interface SalaryRow {
  userId: number; name: string; type: string | null; inPayroll: boolean; monthlySalary: number | null
  allowance: number; weeklyOff: string | null; dailyHours: number; overtimeRate: number | null; outstandingAdvance: number
}
export interface Advance {
  id: number; userId: number; name: string; givenOn: string; amount: number; recovered: number
  outstanding: number; note: string | null; isVoid: boolean; createdBy: string | null
}
export type RunStatus = 'DRAFT' | 'FINAL' | 'PAID'
export interface RunSummary {
  id: number; title: string; from: string; to: string; status: RunStatus; staff: number
  gross: number; deductions: number; net: number; createdAt: string; createdBy: string | null
  paidOn: string | null; paymentMode: string | null
}
export interface Slip {
  id: number; userId: number; name: string; monthlySalary: number; allowance: number; weeklyOff: string | null
  dailyHours: number; overtimeRate: number | null; periodDays: number; weeklyOffDays: number; presentDays: number
  leaveDays: number; absentDays: number; workedMinutes: number; overtimeMinutes: number; dayRate: number
  absentDeduction: number; overtimeAmount: number; bonus: number; gross: number; advanceDeduction: number
  otherDeduction: number; net: number; note: string | null; outstandingAdvance: number
}
export interface RunView { run: RunSummary; slips: Slip[]; notInPayroll: string[] }

export const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const
export const dayLabel = (d: string | null) => (d ? d.charAt(0) + d.slice(1).toLowerCase() : 'None')
export const STATUS_LABEL: Record<RunStatus, string> = { DRAFT: 'Draft', FINAL: 'Final', PAID: 'Paid' }
export const STATUS_TONE: Record<RunStatus, 'amber' | 'blue' | 'green'> = { DRAFT: 'amber', FINAL: 'blue', PAID: 'green' }
export const fmtDays = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
export function fmtHours(min: number) {
  const h = Math.floor(min / 60), m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}
/** "2026-11-01" → "1 Nov 2026" */
export function fmtDate(d: string | null) {
  if (!d) return '—'
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
/** Today in Nepal, "2026-12-22". */
export const todayNpt = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' })
