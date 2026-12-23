import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import Users from './pages/Users'
import Bills from './pages/Bills'
import BillDetail from './pages/BillDetail'
import EndDay from './pages/EndDay'
import NotFound from './pages/NotFound'
import Reports from './pages/Reports'
import Orders from './pages/Orders'
import OrderDetail from './pages/OrderDetail'
import Kitchen from './pages/Kitchen'
import Branches from './pages/Branches'
import Tables from './pages/Tables'
import Terminals from './pages/Terminals'
import Floor from './pages/Floor'
import Customers from './pages/Customers'
import CustomerCredit from './pages/CustomerCredit'
import Promotions from './pages/Promotions'
import Attendance from './pages/Attendance'
import WaiterSales from './pages/WaiterSales'
import MenuReport from './pages/MenuReport'
import Payroll from './pages/Payroll'
import Subscription from './pages/Subscription'
import PayrollRun from './pages/PayrollRun'
import TableQrPage from './pages/TableQr'
import GuestMenu from './pages/GuestMenu'
import GuestOrders from './pages/GuestOrders'
import CashDrawer from './pages/CashDrawer'
import CustomerLoyalty from './pages/CustomerLoyalty'
import NewOrder from './pages/NewOrder'
import Stock from './pages/inventory/Stock'
import ItemLedger from './pages/inventory/ItemLedger'
import Recipes from './pages/inventory/Recipes'
import Production from './pages/inventory/Production'
import Purchases from './pages/inventory/Purchases'
import NewPurchase from './pages/inventory/NewPurchase'
import PurchaseDetail from './pages/inventory/PurchaseDetail'
import Suppliers from './pages/inventory/Suppliers'
import SupplierAccount from './pages/inventory/SupplierAccount'
import EmailSettings from './pages/EmailSettings'
import Organization from './pages/Organization'
import { usePlatformAuth } from './platform/auth'
import PlatformLayout from './platform/PlatformLayout'
import PlatformLogin from './platform/PlatformLogin'
import PlatformOverview from './platform/Overview'
import PlatformRestaurants from './platform/Restaurants'
import RegisterRestaurant from './platform/RegisterRestaurant'
import PlatformRestaurantDetail from './platform/RestaurantDetail'
import PlatformPlans from './platform/Plans'
import PlatformBilling from './platform/Billing'
import PlatformAccount from './platform/Account'

function RequirePlatform({ children }: { children: ReactElement }) {
  const { token } = usePlatformAuth()
  return token ? children : <Navigate to="/platform/login" replace />
}

function RequireAuth({ children }: { children: ReactElement }) {
  const { token } = useAuth()
  return token ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
            <Route path="/login" element={<Login />} />
      <Route path="/platform/login" element={<PlatformLogin />} />
      <Route path="/m/:token" element={<GuestMenu />} />
      <Route
        path="/platform"
        element={
          <RequirePlatform>
            <PlatformLayout />
          </RequirePlatform>
        }
      >
        <Route index element={<PlatformOverview />} />
        <Route path="restaurants" element={<PlatformRestaurants />} />
        <Route path="restaurants/new" element={<RegisterRestaurant />} />
        <Route path="restaurants/:id" element={<PlatformRestaurantDetail />} />
        <Route path="plans" element={<PlatformPlans />} />
        <Route path="billing" element={<PlatformBilling />} />
        <Route path="account" element={<PlatformAccount />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="products" element={<Products />} />
        <Route path="users" element={<Users />} />
        <Route path="bills" element={<Bills />} />
        <Route path="bills/:id" element={<BillDetail />} />
        <Route path="cash" element={<CashDrawer />} />
        <Route path="guest-orders" element={<GuestOrders />} />
        <Route path="offers" element={<Promotions />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="reports/waiters" element={<WaiterSales />} />
        <Route path="reports/menu" element={<MenuReport />} />
        <Route path="payroll" element={<Payroll />} />
        <Route path="subscription" element={<Subscription />} />
        <Route path="payroll/:id" element={<PayrollRun />} />
        <Route path="tables/qr" element={<TableQrPage />} />
        <Route path="end-day" element={<EndDay />} />
        <Route path="reports" element={<Reports />} />
        <Route path="floor" element={<Floor />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/new" element={<NewOrder />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="kitchen" element={<Kitchen />} />
        <Route path="branches" element={<Branches />} />
        <Route path="tables" element={<Tables />} />
        <Route path="terminals" element={<Terminals />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:id/credit" element={<CustomerCredit />} />
        <Route path="customers/:id/loyalty" element={<CustomerLoyalty />} />
        <Route path="email" element={<EmailSettings />} />
        <Route path="organization" element={<Organization />} />
        <Route path="inventory/stock" element={<Stock />} />
        <Route path="inventory/items/:id" element={<ItemLedger />} />
        <Route path="inventory/recipes" element={<Recipes />} />
        <Route path="inventory/production" element={<Production />} />
        <Route path="inventory/purchases" element={<Purchases />} />
        <Route path="inventory/purchases/new" element={<NewPurchase />} />
        <Route path="inventory/purchases/:id" element={<PurchaseDetail />} />
        <Route path="inventory/suppliers" element={<Suppliers />} />
        <Route path="inventory/suppliers/:id" element={<SupplierAccount />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
