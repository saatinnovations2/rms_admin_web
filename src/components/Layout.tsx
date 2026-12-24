import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Building2, CreditCard, Wallet, UtensilsCrossed, Banknote, BadgePercent, Clock, QrCode, UserCheck, Boxes, BookOpenText, CookingPot, ShoppingCart, Truck, Armchair, MonitorSmartphone, BarChart3, ChefHat, ClipboardList, CalendarCheck, Contact, LayoutDashboard, LayoutGrid, LogOut, Mail, Menu, Package, Receipt, Store, Users, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import SalesLive from './SalesLive'
import ScopeBar from './ScopeBar'
import { BranchScopeProvider } from '../lib/branchScope'
import NewOrderPopups from './NewOrderPopups'
import { GuestOrdersBanner } from '../pages/GuestOrders'
import { SubscriptionBanner } from '../pages/Subscription'

const nav = [
  { section: 'Overview' },
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/reports', label: 'Sales reports', icon: BarChart3, end: true },
  { to: '/reports/waiters', label: 'Waiter sales', icon: UserCheck, end: true },
  { to: '/reports/menu', label: 'Menu report', icon: UtensilsCrossed, end: true },
    { to: '/kitchen', label: 'Kitchen performance', icon: ChefHat },
  { section: 'Sales' },
  { to: '/floor', label: 'Live tables', icon: Armchair },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/guest-orders', label: 'Table orders (QR)', icon: QrCode },
  { to: '/bills', label: 'Bills', icon: Receipt },
  { to: '/cash', label: 'Cash drawer', icon: Banknote },
  { to: '/end-day', label: 'End of day', icon: CalendarCheck },
  { to: '/customers', label: 'Customers', icon: Contact },
  { section: 'Inventory' },
  { to: '/inventory/stock', label: 'Stock', icon: Boxes },
  { to: '/inventory/purchases', label: 'Purchases', icon: ShoppingCart },
  { to: '/inventory/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/inventory/recipes', label: 'Recipes', icon: BookOpenText },
  { to: '/inventory/production', label: 'Production', icon: CookingPot },
  { section: 'Setup' },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/offers', label: 'Happy hours & combos', icon: BadgePercent },
  { to: '/branches', label: 'Branches', icon: Store },
    { to: '/tables', label: 'Tables', icon: LayoutGrid },
  { to: '/terminals', label: 'Terminals', icon: MonitorSmartphone },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/attendance', label: 'Attendance', icon: Clock },
  { to: '/payroll', label: 'Payroll', icon: Wallet },
  { section: 'Organization' },
  { to: '/organization', label: 'Organization & settings', icon: Building2 },
  { to: '/email', label: 'Email recipients', icon: Mail },
  { to: '/subscription', label: 'Subscription', icon: CreditCard },
] as const

export default function Layout() {
  const { name, logout } = useAuth()
  const [open, setOpen] = useState(false)

  const sidebar = (
    <nav className="flex h-full flex-col bg-gradient-to-b from-brand-800 to-brand-900 text-brand-100">
      <div className="flex h-16 items-center gap-2 px-5">
        <img src="/logo.png" alt="" className="size-9 rounded-lg ring-1 ring-white/20" />
        <div className="leading-tight">
          <div className="text-sm font-semibold text-white">Restro Park</div>
          <div className="text-xs text-brand-200">Admin</div>
        </div>
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto px-3 pb-2">
                {nav.map((item) => {
          if ('section' in item)
            return (
              <li key={item.section} className="px-3 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-brand-200/70 uppercase">
                {item.section}
              </li>
            )
          const { to, label, icon: Icon } = item
          return (
          <li key={to}>
            <NavLink
              to={to}
              end={'end' in item}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? 'bg-white/15 text-white' : 'hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="size-4" />
                            {label}
            </NavLink>
          </li>
          )
        })}
      </ul>
      <div className="border-t border-white/10 p-3">
        <div className="truncate px-3 pb-2 text-xs text-brand-100/80">Signed in as {name}</div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-4" /> Log out
        </button>
      </div>
    </nav>
  )

  return (
    <BranchScopeProvider>
    <div className="min-h-full">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 lg:block print:hidden">{sidebar}</aside>

      {/* Mobile sidebar */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64">{sidebar}</aside>
          <button onClick={() => setOpen(false)} className="absolute top-4 left-68 rounded-md p-1 text-white" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
      )}

      <div className="lg:pl-60 print:pl-0">
        <header className="sticky top-0 z-30 flex h-14 print:hidden items-center border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <img src="/logo.png" alt="" className="ml-3 size-7 rounded-md" />
          <span className="ml-2 font-semibold text-slate-900">Restro Park Admin</span>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <SalesLive />
          <NewOrderPopups />
          <SubscriptionBanner />
          <GuestOrdersBanner />
          <ScopeBar />
          <Outlet />
        </main>
      </div>
    </div>
    </BranchScopeProvider>
  )
}
