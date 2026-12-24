import { useEffect, useMemo, useState } from 'react'
import { useBranchScope } from './branchScope'
import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { useBranches } from '../pages/Branches'

export const UNITS = ['kg', 'g', 'l', 'ml', 'pcs', 'packet', 'dozen', 'bottle', 'can', 'box', 'plate', 'bundle']
export const PAY_MODES = ['Cash', 'Mobile Payment', 'Bank Transfer', 'Cheque', 'Credit Card']

export interface InvItem {
  id: number
  name: string
  unit: string
  kind: 'RAW' | 'PREPARED'
  category: string | null
  reorderLevel: number | null
  batchYield: number | null
  active: boolean
  recipeLines: number
}
export interface StockRow {
  itemId: number
  name: string
  unit: string
  kind: 'RAW' | 'PREPARED'
  category: string | null
  reorderLevel: number | null
  active: boolean
  quantity: number
  avgCost: number
  value: number
  low: boolean
}
export interface StockList {
  rows: StockRow[]
  totalValue: number
  lowCount: number
}
export interface Movement {
  id: number
  at: string
  type: string
  quantity: number
  unitCost: number
  value: number
  balanceAfter: number
  refType: string | null
  refId: number | null
  refLabel: string | null
  note: string | null
  by: string | null
  branchId: number
  branchName: string
  itemId: number
  itemName: string
  unit: string
}
export interface RecipeLineView {
  itemId: number
  itemName: string
  unit: string
  kind: string
  quantity: number
  unitCost: number
  cost: number
}
export interface ProductRecipe {
  productId: number
  name: string
  group: string
  price: number
  active: boolean
  lines: RecipeLineView[]
  cost: number
  foodCostPercent: number | null
}
export interface PreparedRecipe {
  itemId: number
  name: string
  unit: string
  batchYield: number | null
  lines: RecipeLineView[]
  batchCost: number
  unitCost: number | null
}
export interface ProductionView {
  id: number
  at: string
  branchId: number
  branchName: string
  itemId: number
  itemName: string
  unit: string
  quantity: number
  totalCost: number
  unitCost: number
  note: string | null
  by: string | null
  used: Movement[]
}
export interface UsageRow {
  itemId: number
  name: string
  unit: string
  kind: string
  purchased: number
  produced: number
  usedInSales: number
  usedInProduction: number
  wasted: number
  countDifference: number
  transferred: number
  usedValue: number
  wastedValue: number
}
export interface Supplier {
  id: number
  name: string
  phone: string | null
  address: string | null
  panNumber: string | null
  active: boolean
  purchases: number
  lastPurchase: string | null
  owed: number
}
export interface PurchaseLineView {
  itemId: number
  itemName: string
  unit: string
  quantity: number
  rate: number
  amount: number
}
export interface Purchase {
  id: number
  purchaseDate: string
  supplierId: number
  supplierName: string
  branchId: number
  branchName: string
  supplierBillNo: string | null
  subTotal: number
  discount: number
  vat: number
  total: number
  paidAmount: number
  paymentMode: string | null
  note: string | null
  by: string | null
  createdAt: string
  voided: boolean
  voidReason: string | null
  lines: PurchaseLineView[]
}
export interface SupplierEntry {
  type: 'PURCHASE' | 'PAYMENT'
  id: number
  date: string
  reference: string
  amount: number
  paidNow: number
  paymentMode: string | null
  note: string | null
  by: string | null
  voided: boolean
  voidReason: string | null
  balanceAfter: number | null
}
export interface SupplierLedger {
  supplier: Supplier
  totalPurchased: number
  totalPaid: number
  entries: SupplierEntry[]
}

export function useInvItems() {
  return useQuery({ queryKey: ['inv-items'], queryFn: () => api<InvItem[]>('/inventory/items') })
}
export function useSuppliers() {
  return useQuery({ queryKey: ['inv-suppliers'], queryFn: () => api<Supplier[]>('/inventory/suppliers') })
}

/** Active branches and the one picked on this screen (remembered per browser). */
export function useBranchPick(storageKey = 'inv-branch') {
  const branches = useBranches()
  const active = useMemo(() => (branches.data ?? []).filter((b) => b.isActive), [branches.data])
  const [branchId, setBranchIdState] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem(storageKey)
      return v ? Number(v) : null
    } catch {
      return null
    }
  })
  const [scope] = useBranchScope()
  useEffect(() => {
    if (active.length > 0 && (branchId == null || !active.some((b) => b.id === branchId))) setBranchIdState(active[0].id)
  }, [active, branchId])
  // A branch chosen in the bar at the top wins
  useEffect(() => {
    if (scope && active.some((b) => String(b.id) === scope)) setBranchIdState(Number(scope))
  }, [scope, active])
  const setBranchId = (id: number) => {
    setBranchIdState(id)
    try {
      localStorage.setItem(storageKey, String(id))
    } catch {
      /* storage unavailable */
    }
  }
  return { branches: active, branchId, setBranchId, loading: branches.isLoading }
}

/** 1.5 kg, 250 g, 12 pcs: up to 3 decimals, no trailing zeros. */
export function qty(v: number, unit?: string) {
  const s = (Math.round(v * 1000) / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 })
  return unit ? `${s} ${unit}` : s
}

export const MOVE_LABEL: Record<string, string> = {
  PURCHASE: 'Purchase',
  PURCHASE_VOID: 'Purchase voided',
  SALE: 'Sold',
  SALE_VOID: 'Sale voided',
  PRODUCTION_IN: 'Made',
  PRODUCTION_OUT: 'Used in batch',
  WASTE: 'Waste',
  COUNT: 'Count correction',
  OPENING: 'Stock added',
  TRANSFER_IN: 'Transfer in',
  TRANSFER_OUT: 'Transfer out',
}
