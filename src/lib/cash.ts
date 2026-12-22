export interface CashMovement { id: number; type: 'IN' | 'OUT'; amount: number; reason: string; by: string | null; at: string }
export interface ModeTotal { mode: string; amount: number; bills: number }
export interface CashSession {
  id: number
  branchId: number
  branchName: string
  terminal: string
  status: 'OPEN' | 'CLOSED'
  openingFloat: number
  openedBy: string | null
  openedAt: string
  openingNote: string | null
  closedBy: string | null
  closedAt: string | null
  closingNote: string | null
  cashSales: number
  cashBills: number
  cashIn: number
  cashOut: number
  expectedCash: number
  countedCash: number | null
  difference: number | null
  denominations: Record<string, number> | null
  salesByMode: ModeTotal[]
  movements: CashMovement[]
}
export interface CashCurrent { terminal: string; branchId: number; session: CashSession | null }

/** Nepali notes and coins, largest first. */
export const NOTES = [1000, 500, 100, 50, 20, 10, 5, 2, 1]
