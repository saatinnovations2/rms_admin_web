import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Receipt, CreditCard, LayoutDashboard, LogOut, Menu, Store, UserCog, X } from 'lucide-react'
import { usePlatformAuth } from './auth'

const nav = [
  { to: '/platform', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/platform/restaurants', label: 'Restaurants', icon: Store },
  { to: '/platform/plans', label: 'Plans', icon: CreditCard },
  { to: '/platform/billing', label: 'Billing', icon: Receipt },
  { to: '/platform/account', label: 'My account', icon: UserCog },
]

export default function PlatformLayout() {
  const { name, logout } = usePlatformAuth()
  const [open, setOpen] = useState(false)
  const sidebar = (
    <nav className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center gap-3 px-5">
        <img src="/logo.png" alt="" className="size-9 rounded-lg" />
        <div className="leading-tight">
          <div className="text-sm font-semibold text-white">Restro Park</div>
          <div className="text-xs text-brand-500">Platform console</div>
        </div>
      </div>
      <ul className="flex-1 space-y-1 px-3 py-2">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-white/10 p-3">
        <div className="truncate px-3 pb-2 text-xs text-slate-400">{name}</div>
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/5 hover:text-white">
          <LogOut className="size-4" /> Log out
        </button>
      </div>
    </nav>
  )
  return (
    <div className="min-h-full">
      <aside className="fixed inset-y-0 left-0 hidden w-60 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64">{sidebar}</aside>
          <button onClick={() => setOpen(false)} className="absolute top-4 left-68 p-1 text-white" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
      )}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <span className="ml-3 font-semibold text-slate-900">Platform console</span>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
