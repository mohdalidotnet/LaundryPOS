import {
  BarChart3, Boxes, CalendarClock, CalendarPlus, Car, ClipboardList, FileText, Grid2x2, HandCoins, LayoutDashboard, LogOut,
  MapPin, Percent, ReceiptText, ShoppingCart, Shirt, Truck, UserCheck, Users, Wallet, Building2,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { errorText } from './api'
import { AuthProvider, useAuth } from './auth'
import { CustomerCollection, DriverCommissions, PickupReminders } from './pages/Counter'
import { Dashboard, Hub, Prices, Reports } from './pages/More'
import { Deliveries, Pickups } from './pages/Driver'
import NewSale from './pages/NewSale'
import Orders from './pages/Orders'
import { ResourceScreen } from './resource'
import {
  assignConfig, bookingsConfig, collectionsConfig, customersConfig, deliveriesListConfig, distributionsConfig, driversConfig, expensesConfig,
  itemsConfig, materialsConfig, paymentsConfig, purchasesConfig, receiptsConfig, servicesConfig, stockConfig, stockLedgerConfig,
  supplierPaymentsConfig, suppliersConfig, vehiclesConfig,
} from './screens'
import { Button, Empty, Field, Spinner, ToastProvider } from './ui'

type Right = 'view' | 'add' | 'edit' | 'delete'
/** A POS screen. `screens`: shown when the role can open any of them (rights from Role screen rights). */
interface Screen { path: string; label: string; icon: ReactNode; screens: string[]; right?: Right; element: ReactNode; primary?: boolean }

const deliveriesHub = (
  <Hub title="Deliveries" tabs={[
    { key: 'active', label: 'To deliver', screen: '/deliveries', element: <Deliveries embedded /> },
    { key: 'all', label: 'All deliveries', screen: '/deliveries', config: deliveriesListConfig },
  ]} />
)
const SCREENS: Record<'counter' | 'driver', Screen[]> = {
  counter: [
    { path: '/dashboard', label: 'Home', icon: <LayoutDashboard size={22} />, screens: ['/dashboard'], element: <Dashboard /> },
    { path: '/sale', label: 'New sale', icon: <ShoppingCart size={22} />, screens: ['/orders'], right: 'add', element: <NewSale />, primary: true },
    { path: '/orders', label: 'Orders', icon: <ClipboardList size={22} />, screens: ['/orders'], element: <Orders />, primary: true },
    { path: '/bookings', label: 'Bookings', icon: <CalendarPlus size={22} />, screens: ['/bookings'], element: <ResourceScreen config={bookingsConfig} />, primary: true },
    { path: '/assign', label: 'Assign', icon: <UserCheck size={22} />, screens: ['/assign-drivers'], element: <ResourceScreen config={assignConfig} /> },
    { path: '/pickups', label: 'Pickups', icon: <MapPin size={22} />, screens: ['/pickups'], element: <Pickups /> },
    { path: '/deliveries', label: 'Deliveries', icon: <Truck size={22} />, screens: ['/deliveries'], element: deliveriesHub, primary: true },
    { path: '/collections', label: 'Payments', icon: <HandCoins size={22} />, screens: ['/collections'], element: <ResourceScreen config={collectionsConfig} /> },
    { path: '/customer-collection', label: 'Customer collection', icon: <ReceiptText size={22} />, screens: ['/customer-collections'], element: <CustomerCollection /> },
    { path: '/commissions', label: 'Driver commission', icon: <Percent size={22} />, screens: ['/driver-commissions'], element: <DriverCommissions /> },
    { path: '/customers', label: 'Customers', icon: <Users size={22} />, screens: ['/customers'], element: <ResourceScreen config={customersConfig} /> },
    { path: '/accounts', label: 'Accounts', icon: <Wallet size={22} />, screens: ['/accounts/expenses', '/accounts/payments', '/accounts/receipts'], element: (
      <Hub title="Accounts" tabs={[
        { key: 'exp', label: 'Expenses', screen: '/accounts/expenses', config: expensesConfig },
        { key: 'pay', label: 'Payments', screen: '/accounts/payments', config: paymentsConfig },
        { key: 'rec', label: 'Receipts', screen: '/accounts/receipts', config: receiptsConfig },
      ]} />) },
    { path: '/suppliers', label: 'Suppliers', icon: <Building2 size={22} />, screens: ['/suppliers'], element: (
      <Hub title="Suppliers" tabs={[
        { key: 'sup', label: 'Suppliers', screen: '/suppliers', config: suppliersConfig },
        { key: 'pay', label: 'Supplier payments', screen: '/suppliers', config: supplierPaymentsConfig },
      ]} />) },
    { path: '/inventory', label: 'Inventory', icon: <Boxes size={22} />, screens: ['/inventory'], element: (
      <Hub title="Inventory" tabs={[
        { key: 'stock', label: 'Stock', screen: '/inventory', config: stockConfig },
        { key: 'pur', label: 'Purchases', screen: '/inventory', config: purchasesConfig },
        { key: 'dist', label: 'Issues', screen: '/inventory', config: distributionsConfig },
        { key: 'mat', label: 'Materials', screen: '/inventory', config: materialsConfig },
        { key: 'led', label: 'Ledger', screen: '/inventory', config: stockLedgerConfig },
      ]} />) },
    { path: '/fleet', label: 'Fleet', icon: <Car size={22} />, screens: ['/vehicles', '/drivers'], element: (
      <Hub title="Fleet" tabs={[
        { key: 'veh', label: 'Vehicles', screen: '/vehicles', config: vehiclesConfig },
        { key: 'drv', label: 'Drivers', screen: '/drivers', config: driversConfig },
      ]} />) },
    { path: '/catalog', label: 'Catalog', icon: <Shirt size={22} />, screens: ['/catalog', '/prices'], element: (
      <Hub title="Catalog" tabs={[
        { key: 'items', label: 'Items', screen: '/catalog', config: itemsConfig },
        { key: 'svc', label: 'Service types', screen: '/catalog', config: servicesConfig },
        { key: 'prices', label: 'Price list', screen: '/prices', element: <Prices /> },
      ]} />) },
    { path: '/reports', label: 'Reports', icon: <BarChart3 size={22} />, screens: ['/reports'], element: <Reports /> },
  ],
  driver: [
    { path: '/dashboard', label: 'Home', icon: <LayoutDashboard size={22} />, screens: ['/dashboard'], element: <Dashboard /> },
    { path: '/pickups', label: 'Pickups', icon: <MapPin size={22} />, screens: ['/pickups'], element: <Pickups />, primary: true },
    { path: '/deliveries', label: 'Deliveries', icon: <Truck size={22} />, screens: ['/deliveries'], element: <Deliveries />, primary: true },
    { path: '/bookings', label: 'Bookings', icon: <CalendarClock size={22} />, screens: ['/bookings'], element: <ResourceScreen config={bookingsConfig} />, primary: true },
    { path: '/orders', label: 'Orders', icon: <ClipboardList size={22} />, screens: ['/orders'], element: <Orders /> },
    { path: '/collections', label: 'Payments', icon: <HandCoins size={22} />, screens: ['/collections'], element: <ResourceScreen config={collectionsConfig} /> },
    { path: '/customers', label: 'Customers', icon: <Users size={22} />, screens: ['/customers'], element: <ResourceScreen config={customersConfig} /> },
    { path: '/fleet', label: 'Fleet', icon: <Car size={22} />, screens: ['/vehicles', '/drivers'], element: (
      <Hub title="Fleet" tabs={[
        { key: 'veh', label: 'Vehicles', screen: '/vehicles', config: vehiclesConfig },
        { key: 'drv', label: 'Drivers', screen: '/drivers', config: driversConfig },
      ]} />) },
    { path: '/reports', label: 'Reports', icon: <FileText size={22} />, screens: ['/reports'], element: <Reports /> },
  ],
}

function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await login(username.trim(), password) } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <div className="brand"><span className="brand-mark">FF</span><div><b>FreshFold POS</b><span className="muted small">Counter &amp; driver</span></div></div>
        <Field label="Username"><input className="input" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <div className="form-error" role="alert">{error}</div>}
        <Button size="lg" block type="submit" loading={busy} disabled={!username || !password}>Sign in</Button>
      </form>
    </div>
  )
}

/** Phones: every screen the role can open, as big buttons. */
function MoreMenu({ screens, logout }: { screens: Screen[]; logout: () => void }) {
  return (
    <div className="page">
      <div className="page-head"><h1>All screens</h1></div>
      <div className="quick quick-all">
        {screens.map((s) => <NavLink key={s.path} to={s.path} className="quick-btn">{s.icon}<span>{s.label}</span></NavLink>)}
        <button className="quick-btn" onClick={logout}><LogOut size={22} /><span>Sign out</span></button>
      </div>
    </div>
  )
}

function Shell() {
  const { user, mode, can, logout } = useAuth()
  const location = useLocation()
  if (!mode) {
    return (
      <div className="login"><div className="login-card">
        <Empty title="This app is for counter staff, branch managers and drivers" text={`Signed in as ${user?.username} (${user?.role_code}). Use the main FreshFold app for this role.`} />
        <Button variant="secondary" block icon={<LogOut size={18} />} onClick={logout}>Sign out</Button>
      </div></div>
    )
  }
  const screens = SCREENS[mode].filter((s) => s.screens.some((p) => can(p, s.right ?? 'view')))
  const tabs = screens.filter((s) => s.primary).slice(0, 4)
  const home = tabs[0]?.path ?? screens[0]?.path
  const inMore = !tabs.some((t) => location.pathname.startsWith(t.path))
  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <span className="brand-mark rail-brand">FF</span>
        <div className="rail-links">{screens.map((t) => <NavLink key={t.path} to={t.path} className="rail-link">{t.icon}<span>{t.label}</span></NavLink>)}</div>
        <button className="rail-link" onClick={logout}><LogOut size={22} /><span>Sign out</span></button>
      </nav>
      <div className="main">
        <header className="topbar">
          <span className="brand-mark topbar-brand">FF</span>
          <div className="who"><b>{user?.user_full_name}</b><span className="muted small">{user?.tenant_name ?? ''}{mode === 'driver' ? ' · Driver' : user?.role_code === 'BRANCH_MANAGER' ? ' · Manager' : ' · Counter'}</span></div>
          <span className="grow" />
          <button className="icon-btn topbar-logout" onClick={logout} aria-label="Sign out"><LogOut size={20} /></button>
        </header>
        <PickupReminders />
        <main className="content">
          {!screens.length ? <Empty title="No access" text="Your role has no rights on these screens. Ask an administrator." /> : (
            <Routes>
              {screens.map((t) => <Route key={t.path} path={t.path} element={t.element} />)}
              {can('/orders', 'edit') && <Route path="/orders/:id/edit" element={<NewSale />} />}
              <Route path="/more" element={<MoreMenu screens={screens} logout={logout} />} />
              <Route path="*" element={<Navigate to={home} replace />} />
            </Routes>
          )}
        </main>
      </div>
      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => <NavLink key={t.path} to={t.path} className="tab">{t.icon}<span>{t.label}</span></NavLink>)}
        <NavLink to="/more" className={`tab ${inMore ? 'active' : ''}`}><Grid2x2 size={22} /><span>More</span></NavLink>
      </nav>
    </div>
  )
}

function Root() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner label="Starting…" />
  return user ? <Shell /> : <Login />
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider><Root /></AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
