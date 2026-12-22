export type RestaurantStatus = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'SUSPENDED' | 'NO_PLAN'

export interface Plan {
  id: number
  name: string
  price: number
  durationInDays: number
  maxEmployees: number | null
  maxBranches: number | null
    maxMonthlySales: number | null
  maxTerminals: number | null
  description: string | null
  active: boolean
  restaurantCount: number
}

export interface RestaurantSummary {
  id: number
  name: string
  address: string | null
  contactNumber: string | null
  email: string | null
  panNumber: string | null
  createdAt: string
  status: RestaurantStatus
  suspendedReason: string | null
  planId: number | null
  planName: string | null
  subscriptionStart: string | null
  subscriptionEnd: string | null
  daysLeft: number | null
  branchCount: number
  staffCount: number
  billsThisMonth: number
  maxBranches: number | null
  maxEmployees: number | null
    maxMonthlySales: number | null
  terminalCount: number
  maxTerminals: number | null
}

export interface PlatformUser {
  id: number
  username: string
  fullName: string
  type: string
  active: boolean
}

export interface SubscriptionHistoryItem {
  id: number
  planName: string
  price: number
  startDate: string
  endDate: string
  current: boolean
  createdAt: string
}

export interface RestaurantDetail {
  restaurant: RestaurantSummary
  fiscalYearStart: string | null
  fiscalYearEnd: string | null
  users: PlatformUser[]
  subscriptions: SubscriptionHistoryItem[]
}

export interface Overview {
  restaurants: number
  active: number
  expiringSoon: number
  expired: number
  suspended: number
  noPlan: number
  monthlyRecurringValue: number
  needsAttention: RestaurantSummary[]
  recent: RestaurantSummary[]
}
