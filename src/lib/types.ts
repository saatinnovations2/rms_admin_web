/**
 * Shapes returned by the backend. Some boolean fields come back both with and without
 * the "is" prefix (e.g. "isActive" and "active") depending on the Java class, so the
 * normalize* helpers accept either.
 */

export interface Page<T> {
  data: T
  totalPage: number
  totalData: number
  pageNumber: number
  hasNext: boolean
}

type Raw = Record<string, unknown>
const bool = (r: Raw, a: string, b: string) => Boolean(r[a] ?? r[b] ?? false)
const num = (v: unknown) => (v === null || v === undefined || v === '' ? 0 : Number(v))
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

export type ProductType = 'FOOD' | 'BEVERAGE' | 'OTHERS'
export const PRODUCT_TYPES: ProductType[] = ['FOOD', 'BEVERAGE', 'OTHERS']

export interface Product {
  id: number
  name: string
  productGroup: string
  type: ProductType
  price: number
  isBilling: boolean
  isReconcile: boolean
  isProduced: boolean
  isTaxable: boolean
  isActive: boolean
  averagePrepTime: string
}
export function normalizeProduct(r: Raw): Product {
  return {
    id: num(r.id),
    name: str(r.name),
    productGroup: str(r.productGroup),
    type: (str(r.type) || 'FOOD') as ProductType,
    price: num(r.price),
    isBilling: bool(r, 'isBilling', 'billing'),
    isReconcile: bool(r, 'isReconcile', 'reconcile'),
    isProduced: bool(r, 'isProduced', 'produced'),
    isTaxable: bool(r, 'isTaxable', 'taxable'),
    isActive: bool(r, 'isActive', 'active'),
    averagePrepTime: str(r.averagePrepTime),
  }
}
export interface ProductInput {
  name: string
  productGroup: string
  type: ProductType
  price: number
  isBilling: boolean
  isReconcile: boolean
  isProduced: boolean
  isTaxable: boolean
  averagePrepTime: string
}

export const USER_TYPES = ['ADMIN', 'WAITER', 'KITCHEN_USER'] as const
export type UserType = (typeof USER_TYPES)[number]
export interface User {
  id: number
  username: string
  fullName: string
  email: string
  isActive: boolean
  type: string
  roles: string[]
}
export function normalizeUser(r: Raw): User {
  return {
    id: num(r.id),
    username: str(r.username),
    fullName: str(r.fullName),
    email: str(r.email),
    isActive: bool(r, 'isActive', 'active'),
    type: str(r.type),
    roles: Array.isArray(r.roles) ? (r.roles as unknown[]).map(String) : [],
  }
}
export interface Role {
  id: number
  name: string
  description: string
}

export interface BillItem {
  itemName: string
  quantity: number
  price: number
  productId: number
  group: string
  type: string
}
export interface Bill {
  id: number
  invoiceNumber: string
  branchId: number
  branchName: string
  fiscalYear: string
  billDate: string // UTC
  subTotal: number
  grandTotal: number
  taxAmount: number
  discountAmount: number
  pointsEarned: number
  pointsRedeemed: number
  loyaltyDiscount: number
  customerId: number | null
  customer: string
  customerPan: string
  customerAddress: string
  paymentMode: string
  terminal: string
  organizationName: string
  organizationAddress: string
  organizationPan: string
  isVoid: boolean
  payments: { mode: string; amount: number }[]
  creditAmount: number
  voidReason: string | null
  voidedBy: string | null
  voidedAt: string | null
  items: BillItem[]
}
export function normalizeBill(r: Raw): Bill {
  return {
    id: num(r.id),
    invoiceNumber: str(r.invoiceNumber),
    branchId: num(r.branchId),
    branchName: str(r.branchName),
    fiscalYear: str(r.fiscalYear),
    billDate: str(r.billDate),
    subTotal: num(r.subTotal),
    grandTotal: num(r.grandTotal),
    taxAmount: num(r.taxAmount),
    discountAmount: num(r.discountAmount),
    pointsEarned: num(r.pointsEarned),
    pointsRedeemed: num(r.pointsRedeemed),
    loyaltyDiscount: num(r.loyaltyDiscount),
    customerId: r.customerId == null ? null : num(r.customerId),
    customer: str(r.customer),
    customerPan: str(r.customerPan),
    customerAddress: str(r.customerAddress),
    paymentMode: str(r.paymentMode),
    terminal: str(r.terminal),
    organizationName: str(r.organizationName),
    organizationAddress: str(r.organizationAddress),
    organizationPan: str(r.organizationPan),
    isVoid: bool(r, 'isVoid', 'void'),
    payments: Array.isArray(r.payments) ? (r.payments as Raw[]).map((p) => ({ mode: str(p.mode), amount: num(p.amount) })) : [],
    creditAmount: num(r.creditAmount),
    voidReason: r.voidReason == null ? null : str(r.voidReason),
    voidedBy: r.voidedBy == null ? null : str(r.voidedBy),
    voidedAt: r.voidedAt == null ? null : str(r.voidedAt),
    items: Array.isArray(r.items)
      ? (r.items as Raw[]).map((i) => ({
          itemName: str(i.itemName),
          quantity: num(i.quantity),
          price: num(i.price),
          productId: num(i.productId),
          group: str(i.group),
          type: str(i.type),
        }))
      : [],
  }
}

export interface EndDay {
  id: number
  totalSales: number
  totalNetSales: number
  totalTax: number
  totalBills: number
  startingBill: string
  endingBill: string
  employee: string
  totalVoids: number
  addedDateTime: string // already Nepal local time
  branchName: string
  terminal: string
}
export function normalizeEndDay(r: Raw): EndDay {
  return {
    id: num(r.id),
    totalSales: num(r.totalSales),
    totalNetSales: num(r.totalNetSales),
    totalTax: num(r.totalTax),
    totalBills: num(r.totalBills),
    startingBill: str(r.startingBill),
    endingBill: str(r.endingBill),
    employee: str(r.employee),
    totalVoids: num(r.totalVoids),
    addedDateTime: str(r.addedDateTime),
    branchName: str(r.branchName),
    terminal: str(r.terminal),
  }
}

export interface Organization {
  id: number
  name: string
  address: string
  contactNumber: string
  email: string
  panNumber: string
  fiscalYearStart: string
  fiscalYearEnd: string
  /** Heading of printed bills (ESTIMATE unless changed) and the line at their bottom. */
  billTitle?: string | null
  billFooter?: string | null
  plan?: { name?: string; price?: number; durationInDays?: number; startTime?: string; endTime?: string; active?: boolean } | null
}

export interface DayStats {
  totalBills: number
  totalDiscount: number
  totalTax: number
  totalRevenue: number
}

export interface ReportStat {
  totalRevenue: number | null
  totalOrders: number | null
  avgRevenuePerOrder: number | null
  dailySalesDTOList: { date: string; totalSales: number }[] | null
  bestSellingProducts: { itemName: string; quantitySold: number }[] | null
}

export interface Branch {
  id: number
  name: string
  address: string
  code: string
  isActive: boolean
}
export function normalizeBranch(r: Raw): Branch {
  return { id: num(r.id), name: str(r.name), address: str(r.address), code: str(r.code ?? r.branchCode), isActive: bool(r, 'isActive', 'active') }
}

export interface RestTable {
  id: number
  tableName: string
  branchId: number
  branchName: string
  capacity: number
  status: string
  isActive: boolean
}
export function normalizeTable(r: Raw): RestTable {
  return {
    id: num(r.id),
    tableName: str(r.tableName),
    branchId: num(r.branchId),
    branchName: str(r.branchName),
    capacity: num(r.capacity),
    status: str(r.status),
    isActive: bool(r, 'isActive', 'active'),
  }
}

export interface Customer {
  id: number
  name: string
  email: string
  phone: string
  address: string
  panNumber: string
  loyaltyPoints: number
  isActive: boolean
}
export function normalizeCustomer(r: Raw): Customer {
  return {
    id: num(r.id),
    name: str(r.name),
    email: str(r.email),
    phone: str(r.phone),
    address: str(r.address),
    panNumber: str(r.panNumber),
    loyaltyPoints: num(r.loyaltyPoints),
    isActive: bool(r, 'isActive', 'active'),
  }
}

export interface EmailRecipient {
  id: number
  emailAddress: string
  name: string
  groupName: string
  isActive: boolean
}
export function normalizeEmail(r: Raw): EmailRecipient {
  return {
    id: num(r.id),
    emailAddress: str(r.emailAddress),
    name: str(r.name),
    groupName: str(r.groupName),
    isActive: bool(r, 'isActive', 'active'),
  }
}

export interface FullReport extends ReportStat {
  dineInOrders: number | null
  takeawayOrders: number | null
  deliveryOrders: number | null
  totalGuest: number | null
  bestSellingCategories: { categoryName: string; totalSales: number }[] | null
  paymentModeSalesResponses: { paymentMode: string; totalSales: number }[] | null
  orderTypeSalesResponses: { orderType: string; total: number }[] | null
}

export interface OrderItem {
  id: number
  productId: number
  name: string
  quantity: number
  price: number
  isVoid: boolean
  modification: string
  kotId: string
  botId: string
  /** Pending, In Progress, Completed, Billed, Cancelled */
  kitchenStatus: string
  seen: boolean
  done: boolean
  productType: string
}
export interface OrderVoid {
  id: number
  productName: string
  voidedQuantity: number
  reason: string
  voidedBy: string
  refundAmount: number
  createdAt: string
}
export interface Order {
  id: number
  tableNumber: string
  status: string
  customerName: string
  isBilled: boolean
  orderType: string
  orderPlacedTime: string // UTC
  items: OrderItem[]
  voids: OrderVoid[]
  total: number
  isCancelled: boolean
  branchId: number
  branchName: string
  branchCode: string
  terminal: string
  guest: number
  employee: string
  customerId: number | null
  invoiceNumber: string
  /** Some items are on bills already (split bill); the rest is still to be billed. */
  partBilled: boolean
  /** Tables joined into this order by a merge. */
  mergedTables: string[]
  /** This order's items were merged into that order. */
  mergedInto: number | null
}
export function normalizeOrder(r: Raw): Order {
  const items: OrderItem[] = Array.isArray(r.orderDetails)
    ? (r.orderDetails as Raw[]).map((d) => ({
        id: num(d.id),
        productId: num(d.productId),
        name: str(d.itemTitle),
        quantity: num(d.quantity),
        price: num(d.price),
        isVoid: bool(d, 'isVoid', 'void'),
        modification: str(d.modification),
        kotId: str(d.kotId),
        botId: str(d.botId),
        kitchenStatus: str(d.kitchenStatus),
        seen: bool(d, 'seen', 'isSeen'),
        done: bool(d, 'done', 'isDone'),
        productType: str(d.productType),
      }))
    : []
  return {
    id: num(r.id),
    tableNumber: str(r.tableNumber),
    status: str(r.status),
    customerName: str(r.customerName),
    isBilled: bool(r, 'isBilled', 'billed'),
    orderType: str(r.orderType),
    orderPlacedTime: str(r.orderPlacedTime),
    items,
    voids: Array.isArray(r.voidOrderDetails)
      ? (r.voidOrderDetails as Raw[]).map((v) => ({
          id: num(v.id),
          productName: str(v.productName),
          voidedQuantity: num(v.voidedQuantity),
          reason: str(v.reason),
          voidedBy: str(v.voidedBy),
          refundAmount: num(v.refundAmount),
          createdAt: str(v.createdAt),
        }))
      : [],
    total: items.filter((i) => !i.isVoid).reduce((s, i) => s + i.quantity * i.price, 0),
    isCancelled: bool(r, 'isCancelled', 'cancelled') || str(r.status) === 'VOIDED',
    branchId: num(r.branchId),
    branchName: str(r.branchName),
    branchCode: str(r.branchCode),
    terminal: str(r.terminal),
    guest: num(r.guest),
    employee: str(r.employee),
    customerId: r.customerId == null ? null : num(r.customerId),
    invoiceNumber: str(r.invoiceNumber),
    partBilled: bool(r, 'partBilled', 'isPartBilled'),
    mergedTables: Array.isArray(r.mergedTables) ? (r.mergedTables as unknown[]).map(String) : [],
    mergedInto: r.mergedInto == null ? null : num(r.mergedInto),
  }
}

/** "T4 + T3" for a merged order, else its table. */
export function tablesLabel(o: { tableNumber: string; mergedTables: string[] }): string {
  return [o.tableNumber, ...o.mergedTables].filter(Boolean).join(' + ')
}

export interface KitchenItem {
  id: number
  itemName: string
  quantity: number
  employee: string
  status: string
  completeStatus: boolean
  preparedTime: string // HH:mm:ss
  expectedPreparationTime: string
  extraTime: string
  orderEfficiencyScore: number | null
  delayedStatus: boolean
  kotId: number | null
  botId: number | null
  branchName: string
  branchCode?: string
  terminal: string
  startTime: string // UTC
  /** Full ticket number, e.g. "KOT-KTM-T2-011". */
  ticket?: string | null
  orderId?: number | null
  tableNumber?: string | null
}

// ---------------------------------------------------------------- credit

export interface CreditSummary {
  customerId: number
  name: string
  phone: string
  active: boolean
  totalCredit: number
  totalPaid: number
  balance: number
  creditBills: number
  lastBillAt: string | null
  lastPaymentAt: string | null
}

export interface LedgerEntry {
  type: 'BILL' | 'PAYMENT'
  id: number
  date: string | null
  reference: string
  billId: number | null
  amount: number
  paymentMode: string | null
  note: string | null
  by: string | null
  voided: boolean
  voidReason: string | null
  balanceAfter: number | null
}

export interface CreditLedger {
  summary: CreditSummary
  entries: LedgerEntry[]
}
