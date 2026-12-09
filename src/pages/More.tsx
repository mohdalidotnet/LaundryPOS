/* Dashboard, reports, price list and the tabbed screens (accounts, inventory, fleet, catalog…). */
import { CalendarClock, ClipboardList, Coins, ExternalLink, FileText, PackageCheck, ShoppingCart, Truck, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorText, http, pdfUrl } from '../api'
import { useAuth } from '../auth'
import { CustomerField, type Picked } from '../customer'
import { date, label, money, time, today } from '../format'
import { ResourceScreen, type ResourceConfig } from '../resource'
import type { PriceMatrix, Row } from '../types'
import { Button, Empty, Field, Pill, SearchBox, Sheet, Spinner, Tabs, useLookup, useWide } from '../ui'

/* ------------------------------------------------------------------ tabbed screen */
export interface HubTab { key: string; label: string; screen: string; config?: ResourceConfig; element?: ReactNode }
export function Hub({ title, tabs }: { title: string; tabs: HubTab[] }) {
  const { can } = useAuth()
  const shown = tabs.filter((t) => can(t.screen))
  const [tab, setTab] = useState(shown[0]?.key ?? '')
  const cur = shown.find((t) => t.key === tab) ?? shown[0]
  if (!cur) return <Empty title="No access" text="Your role cannot open these screens." />
  return (
    <div className="page">
      <div className="page-head"><h1>{title}</h1></div>
      {shown.length > 1 && <Tabs value={cur.key} tabs={shown} onChange={setTab} />}
      {cur.config ? <ResourceScreen key={cur.key} config={cur.config} embedded /> : cur.element}
    </div>
  )
}

/* ------------------------------------------------------------------ dashboard */
interface Dash {
  today: string
  kpis: { orders_today: number; billed_today: number; collected_today: number; open_orders: number; ready_to_deliver: number; outstanding_balance: number; pending_pickups: number; active_customers: number | null }
  status_counts: Record<string, number>
  payment_mix: { tran_type: string; amount: number; n: number }[]
  /** today only: CASH, CARD, FARWAN, CHEQUE, then DISCOUNT */
  collections_today?: { tran_type: string; amount: number; n: number }[]
  recent_orders: { order_id: number; order_no: string; customer_name: string; order_date: string; status: string; total_due: number; balance: number }[]
  upcoming_pickups: { booking_id: number; booking_date: string; booking_time: string; status: string; customer__customer_name: string; pickup_address: string | null }[]
}
const PIPE = ['COLLECTED_TAGGED', 'WASHING', 'IRONING', 'READY_TO_DELIVER', 'PAYMENTS_DONE']

export function Dashboard() {
  const { user, can, mode } = useAuth()
  const navigate = useNavigate()
  const [d, setD] = useState<Dash | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { http.get<Dash>('/dashboard/').then(setD).catch((e) => setError(errorText(e))) }, [])
  if (error) return <Empty title="Dashboard not available" text={error} />
  if (!d) return <Spinner />
  const k = d.kpis
  const quick: [string, ReactNode, string, boolean][] = mode === 'driver'
    ? [['Pickups', <CalendarClock size={20} />, '/pickups', can('/pickups')], ['Deliveries', <Truck size={20} />, '/deliveries', can('/deliveries')]]
    : [['New sale', <ShoppingCart size={20} />, '/sale', can('/orders', 'add')], ['Book pickup', <CalendarClock size={20} />, '/bookings', can('/bookings', 'add')],
      ['Orders', <ClipboardList size={20} />, '/orders', can('/orders')], ['Deliveries', <PackageCheck size={20} />, '/deliveries', can('/deliveries')]]
  return (
    <div className="page">
      <div className="page-head"><h1>Hello, {user?.user_full_name.split(' ')[0]}</h1><span className="muted small">{date(d.today)} · {k.open_orders} open · {k.ready_to_deliver} ready</span></div>
      <div className="quick">{quick.filter((q) => q[3]).map(([t, icon, to]) => <button key={to} className="quick-btn" onClick={() => navigate(to)}>{icon}<span>{t}</span></button>)}</div>
      <div className="kpis">
        <Kpi icon={<ClipboardList size={18} />} label="Orders today" value={String(k.orders_today)} sub={`Billed ${money(k.billed_today)}`} />
        <Kpi icon={<Wallet size={18} />} label="Collected today" value={money(k.collected_today)} />
        <Kpi icon={<Coins size={18} />} label="Outstanding" value={money(k.outstanding_balance)} tone="due" />
        <Kpi icon={<CalendarClock size={18} />} label="Pickups pending" value={String(k.pending_pickups)} />
      </div>
      <div className="card">
        <b>Production</b>
        <div className="pipe">{PIPE.map((s) => <div key={s} className="pipe-step"><b>{d.status_counts[s] ?? 0}</b><span className="muted small">{label(s)}</span></div>)}</div>
      </div>
      <div className="two-col">
        <div className="card">
          <b>Recent orders</b>
          {!d.recent_orders.length ? <span className="muted small">No orders yet.</span> : d.recent_orders.slice(0, 8).map((o) => (
            <div key={o.order_id} className="row small"><span className="grow"><b>{o.order_no}</b> · {o.customer_name}</span><Pill value={o.status} /><b className="num">{money(o.total_due)}</b></div>
          ))}
        </div>
        <div className="card">
          <b>Upcoming pickups</b>
          {!d.upcoming_pickups.length ? <span className="muted small">No pickups scheduled.</span> : d.upcoming_pickups.slice(0, 8).map((p) => (
            <div key={p.booking_id} className="row small"><span className="grow"><b>#{p.booking_id}</b> · {p.customer__customer_name}<span className="muted"> · {p.pickup_address ?? ''}</span></span><span className="muted">{date(p.booking_date)} {time(p.booking_time)}</span></div>
          ))}
        </div>
      </div>
      {!!d.collections_today?.length && (
        <div className="card"><b>Collections by mode today</b>
          <div className="chips">{d.collections_today.map((p) => <span key={p.tran_type} className="chip chip-sm">{label(p.tran_type)} · {money(p.amount)} ({p.n})</span>)}</div>
        </div>
      )}
    </div>
  )
}
const Kpi = ({ icon, label: l, value, sub, tone }: { icon: ReactNode; label: string; value: string; sub?: string; tone?: string }) => (
  <div className="kpi">{icon}<span className="muted small">{l}</span><b className={tone}>{value}</b>{sub && <span className="muted small">{sub}</span>}</div>
)

/* ------------------------------------------------------------------ price list (read only) */
export function Prices() {
  const [m, setM] = useState<PriceMatrix | null>(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => { http.get<PriceMatrix>('/prices/matrix/').then(setM).catch((e) => setError(errorText(e))) }, [])
  const services = useMemo(() => (m?.services ?? []).filter((s) => m!.items.some((i) => m!.rates[`${i.item_id}-${s.service_type_id}`]?.active)), [m])
  if (error) return <Empty title="Price list not available" text={error} />
  if (!m) return <Spinner />
  const needle = q.trim().toLowerCase()
  const items = m.items.filter((i) => !needle || [i.item_name, i.local_name, i.item_code].some((x) => x?.toLowerCase().includes(needle)))
  return (
    <div className="stack">
      <SearchBox value={q} onChange={setQ} placeholder="Search item" />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Item</th>{services.map((s) => <th key={s.service_type_id} className="num">{s.service_type_name}</th>)}</tr></thead>
          <tbody>{items.map((i) => (
            <tr key={i.item_id}><td><b>{i.item_name}</b>{i.dynamic_price && <> <span className="pill pill-warn">Dynamic</span></>}{i.local_name && <div className="muted small">{i.local_name}</div>}</td>
              {services.map((s) => { const r = m.rates[`${i.item_id}-${s.service_type_id}`]; return <td key={s.service_type_id} className="num">{r?.active ? money(r.rate) : '—'}</td> })}</tr>
          ))}</tbody>
        </table>
      </div>
      <span className="muted small">Rates are changed in the main FreshFold app (Prices).</span>
    </div>
  )
}

/* ------------------------------------------------------------------ reports (PDF) */
interface CatLookup { param: string; lookup: string; label: string; required: boolean }
interface CatReport { code: string; title: string; description: string; uses_dates: boolean; status_options: string[]; extra: string[]; lookups: CatLookup[] }
interface Catalog { reports: CatReport[]; choices: Record<string, string[]> }

const iso = (d: Date) => d.toLocaleDateString('en-CA')
function preset(k: string): [string, string] {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth()
  if (k === 'yesterday') { const d = new Date(n); d.setDate(d.getDate() - 1); return [iso(d), iso(d)] }
  if (k === 'week') { const d = new Date(n); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [iso(d), iso(n)] }
  if (k === 'month') return [iso(new Date(y, m, 1)), iso(n)]
  if (k === 'last-month') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]
  return [today(), today()]
}
const PRESETS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['last-month', 'Last month']] as const

export function Reports() {
  const [cat, setCat] = useState<Catalog | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<CatReport | null>(null)
  useEffect(() => { http.get<Catalog>('/reports/catalog/').then(setCat).catch((e) => setError(errorText(e))) }, [])
  if (error) return <Empty title="Reports not available" text={error} />
  if (!cat) return <Spinner />
  return (
    <div className="page">
      <div className="page-head"><h1>Reports</h1></div>
      {!cat.reports.length ? <Empty title="No reports" text="Your role cannot open any report." /> : (
        <div className="cards">{cat.reports.map((r) => (
          <button key={r.code} className="card list-card" onClick={() => setOpen(r)}><div className="row"><FileText size={20} /><b>{r.title}</b></div><span className="muted small">{r.description}</span></button>
        ))}</div>
      )}
      {open && <ReportSheet key={open.code} report={open} choices={cat.choices} onClose={() => setOpen(null)} />}
    </div>
  )
}

function ReportSheet({ report, choices, onClose }: { report: CatReport; choices: Record<string, string[]>; onClose: () => void }) {
  const wide = useWide()
  const [[from, to], setRange] = useState(preset('today'))
  const [status, setStatus] = useState('')
  const [extra, setExtra] = useState<Row>({})
  const [picks, setPicks] = useState<Row>({})
  const [customer, setCustomer] = useState<Picked | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const run = async () => {
    if (report.uses_dates && (!from || !to || from > to)) return setError('Choose a valid date range.')
    const missing = report.lookups.find((l) => l.required && !picks[l.param])
    if (missing) return setError(`Choose a ${missing.label.toLowerCase()}.`)
    const p: Row = { ...extra, ...picks }
    if (report.uses_dates) { p.date_from = from; p.date_to = to }
    if (status) p.status = status
    for (const k of Object.keys(p)) if (!p[k]) delete p[k]
    setBusy(true); setError('')
    try {
      const qs = new URLSearchParams(p as Record<string, string>).toString()
      const u = await pdfUrl(`/reports/${report.code}/pdf/?${qs}`)
      setUrl(u)
      if (!wide) window.open(u, '_blank')
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Sheet wide title={report.title} onClose={onClose}
      footer={<>{url && <a className="btn btn-secondary btn-lg" href={url} target="_blank" rel="noreferrer"><ExternalLink size={18} /><span>Open PDF</span></a>}<Button size="lg" block loading={busy} onClick={run}>Show report</Button></>}>
      <div className="form">
        {report.uses_dates && (
          <>
            <div className="chips">{PRESETS.map(([k, t]) => { const [f, tt] = preset(k); return <button key={k} className={`chip chip-sm ${f === from && tt === to ? 'on' : ''}`} onClick={() => setRange([f, tt])}>{t}</button> })}</div>
            <div className="two">
              <Field label="From"><input type="date" className="input" value={from} onChange={(e) => setRange([e.target.value, to])} /></Field>
              <Field label="To"><input type="date" className="input" value={to} onChange={(e) => setRange([from, e.target.value])} /></Field>
            </div>
          </>
        )}
        {!!report.status_options.length && <Field label="Status"><select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{report.status_options.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>}
        {report.extra.map((x) => (
          <Field key={x} label={label(x)}><select className="input" value={extra[x] ?? ''} onChange={(e) => setExtra({ ...extra, [x]: e.target.value })}><option value="">All</option>{(choices[x] ?? []).map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></Field>
        ))}
        {report.lookups.map((l) => l.lookup === 'customers'
          ? <Field key={l.param} label={`${l.label}${l.required ? ' *' : ''}`}><CustomerField value={customer} onChange={(c) => { setCustomer(c); setPicks({ ...picks, [l.param]: c ? c.value : '' }) }} /></Field>
          : <LookupSelect key={l.param} spec={l} value={String(picks[l.param] ?? '')} onChange={(v) => setPicks({ ...picks, [l.param]: v })} />)}
        {error && <div className="form-error">{error}</div>}
        {url && wide && <iframe className="pdf-frame" src={url} title={report.title} />}
      </div>
    </Sheet>
  )
}
function LookupSelect({ spec, value, onChange }: { spec: CatLookup; value: string; onChange: (v: string) => void }) {
  const opts = useLookup(spec.lookup)
  return <Field label={`${spec.label}${spec.required ? ' *' : ''}`}><select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{spec.required ? 'Choose…' : 'All'}</option>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
}
