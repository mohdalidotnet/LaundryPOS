/* Counter screens: Customer collection (credit invoices), House driver commission, pickup reminders. */
import { BellRing, BookOpenText, HandCoins, Percent, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorText, http, list, uuid } from '../api'
import { useAuth } from '../auth'
import { CustomerField, type Picked } from '../customer'
import { date, label, money, PAY_MODES, r2, time } from '../format'
import type { Row } from '../types'
import { Button, Chips, Empty, Field, Pill, PrintButton, SearchBox, Sheet, Spinner, Tabs, useToast, WhatsAppButton } from '../ui'

/* ================================================================== Customer collection */
interface Invoice { invoice_id: number; invoice_no: string; order_id: number; order_no: string; invoice_date: string; due_date: string | null; invoice_amount: number; paid_amount: number; balance: number; status: string }
interface CreditCustomer { customer_id: number; customer_name: string; mobile: string; invoices: number; outstanding: number; oldest: string }

export function CustomerCollection() {
  const [tab, setTab] = useState<'due' | 'ledger' | 'all'>('due')
  const [ledgerFor, setLedgerFor] = useState<Picked | null>(null)
  const showLedger = (c: Picked) => { setLedgerFor(c); setTab('ledger') }
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<CreditCustomer[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Picked | null>(null)

  const load = useCallback(() => {
    setError(''); setRows(null)
    http.get<CreditCustomer[]>('/customer-invoices/customers/', { search: q.trim() || undefined })
      .then(setRows).catch((e) => { setError(errorText(e)); setRows([]) })
  }, [q])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  const total = r2((rows ?? []).reduce((t, r) => t + Number(r.outstanding), 0))

  return (
    <div className="page">
      <div className="page-head"><h1>Customer collection</h1>{rows && <span className="muted small">{rows.length} customers · {money(total)} on credit</span>}</div>
      <Tabs value={tab} tabs={[{ key: 'due', label: 'Credit due' }, { key: 'ledger', label: 'Customer ledger' }, { key: 'all', label: 'All credit invoices' }]} onChange={setTab} />
      {tab === 'all' ? <InvoiceList /> : tab === 'ledger' ? <CustomerLedger customer={ledgerFor} onCustomer={setLedgerFor} /> : (
        <>
          <div className="page-top">
            <SearchBox value={q} onChange={setQ} placeholder="Search customers with credit (name or mobile)" />
            <button className="icon-btn" onClick={load} aria-label="Refresh"><RefreshCw size={18} /></button>
          </div>
          <div className="stack"><span className="muted small">Or search any customer to collect from:</span><CustomerField value={null} onChange={(c) => c && setOpen(c)} /></div>
          {error && <div className="form-error">{error}</div>}
          {rows === null ? <Spinner /> : !rows.length ? <Empty icon={<HandCoins size={30} />} title="No credit due" text="Credit sales show here until they are paid." /> : (
            <div className="cards">
              {rows.map((r) => (
                <button key={r.customer_id} className="card order-card" onClick={() => setOpen({ value: r.customer_id, label: `${r.customer_name} · ${r.mobile}` })}>
                  <div className="row"><b>{r.customer_name}</b><span className="muted small">{r.mobile}</span><span className="grow" /><b className="due">{money(r.outstanding)}</b></div>
                  <div className="row small muted">{r.invoices} open invoice{r.invoices === 1 ? '' : 's'} · latest {date(r.oldest)}<span className="grow" />
                    <span role="button" tabIndex={0} className="chip chip-sm" onClick={(e) => { e.stopPropagation(); showLedger({ value: r.customer_id, label: `${r.customer_name} · ${r.mobile}` }) }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); showLedger({ value: r.customer_id, label: `${r.customer_name} · ${r.mobile}` }) } }}><BookOpenText size={14} /> Ledger</span></div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {open && <CollectCreditSheet customer={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load() }} />}
    </div>
  )
}

interface LedgerRow { sl_no: number; date: string; kind: 'ORDER' | 'PAYMENT'; order_id: number | null; order_no: string | null; ref: string | null; due_amount: number; collected_amount: number; balance: number }
interface Ledger { customer_id: number; customer_name: string; mobile: string; opening_balance: number; rows: LedgerRow[]; total_due: number; total_collected: number; closing_balance: number }

/** Customer ledger: Sl no, date, order #, due amount, collected amount, running balance. */
function CustomerLedger({ customer, onCustomer }: { customer: Picked | null; onCustomer: (c: Picked | null) => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [data, setData] = useState<Ledger | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [collect, setCollect] = useState(false)
  const load = useCallback(() => {
    if (!customer) { setData(null); return }
    setLoading(true); setError('')
    http.get<Ledger>('/customer-invoices/ledger/', { customer_id: customer.value, date_from: from || undefined, date_to: to || undefined })
      .then(setData).catch((e) => { setError(errorText(e)); setData(null) }).finally(() => setLoading(false))
  }, [customer, from, to])
  useEffect(load, [load])
  return (
    <div className="stack">
      <div className="stack"><span className="muted small">Customer (search by name or mobile)</span><CustomerField value={customer} onChange={(c) => onCustomer(c)} /></div>
      <div className="two">
        <Field label="From"><input type="date" className="input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><input type="date" className="input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      {error && <div className="form-error">{error}</div>}
      {!customer ? <Empty icon={<Search size={30} />} title="Search a customer" text="Pick a customer above to see their ledger." />
        : loading && !data ? <Spinner /> : data && (
        <>
          <div className="table-wrap"><table className="table ledger">
            <thead><tr><th className="num">Sl no</th><th>Date</th><th>Order #</th><th className="num">Due amount</th><th className="num">Collected amount</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {from && <tr><td /><td>{date(from)}</td><td><i>Opening balance</i></td><td /><td /><td className="num"><b>{money(data.opening_balance)}</b></td></tr>}
              {!data.rows.length && <tr><td colSpan={6} className="muted">No orders or payments in this period.</td></tr>}
              {data.rows.map((r) => (
                <tr key={`${r.kind}-${r.sl_no}`}>
                  <td className="num">{r.sl_no}</td><td>{date(r.date)}</td>
                  <td><b>{r.order_no ?? '—'}</b>{r.kind === 'PAYMENT' && <div className="muted small">Payment {r.ref}</div>}</td>
                  <td className="num">{Number(r.due_amount) ? money(r.due_amount) : ''}</td>
                  <td className="num">{Number(r.collected_amount) ? money(r.collected_amount) : ''}</td>
                  <td className="num"><b className={Number(r.balance) > 0 ? 'due' : ''}>{money(r.balance)}</b></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td /><td /><td><b>Total</b></td><td className="num"><b>{money(data.total_due)}</b></td><td className="num"><b>{money(data.total_collected)}</b></td><td className="num"><b className={Number(data.closing_balance) > 0 ? 'due' : ''}>{money(data.closing_balance)}</b></td></tr></tfoot>
          </table></div>
          <div className="row"><span className="grow" /><Button variant="success" onClick={() => setCollect(true)}><HandCoins size={18} /> Collect</Button></div>
        </>
      )}
      {collect && customer && <CollectCreditSheet customer={customer} onClose={() => setCollect(false)} onDone={() => { setCollect(false); load() }} />}
    </div>
  )
}

function InvoiceList() {
  const [status, setStatus] = useState('')
  const [rows, setRows] = useState<(Invoice & Row)[] | null>(null)
  useEffect(() => {
    setRows(null)
    list<Invoice & Row>('/customer-invoices/', { status: status || undefined, ordering: '-invoice_id', page_size: 100 }).then(setRows).catch(() => setRows([]))
  }, [status])
  return (
    <div className="stack">
      <div className="chips scroll-x">{['', 'OPEN', 'PARTIAL', 'PAID', 'CANCELLED'].map((s) => <button key={s} className={`chip chip-sm ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s ? label(s) : 'All'}</button>)}</div>
      {rows === null ? <Spinner /> : !rows.length ? <Empty title="No credit invoices" /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Invoice</th><th>Customer</th><th>Order</th><th className="num">Amount</th><th className="num">Paid</th><th className="num">Balance</th><th>Status</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.invoice_id}><td><b>{r.invoice_no}</b><div className="muted small">{date(r.invoice_date)}</div></td><td>{r.customer_name}</td><td>{r.order_no}</td>
              <td className="num">{money(r.invoice_amount)}</td><td className="num">{money(r.paid_amount)}</td><td className="num"><b className={Number(r.balance) > 0 ? 'due' : ''}>{money(r.balance)}</b></td><td><Pill value={r.status} /></td></tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  )
}

/** Receive money from a customer against their open credit invoices (oldest first, or the ticked ones). */
function CollectCreditSheet({ customer, onClose, onDone }: { customer: Picked; onClose: () => void; onDone: () => void }) {
  const { can } = useAuth()
  const toast = useToast()
  const [invoices, setInvoices] = useState<Invoice[] | null>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [amount, setAmount] = useState('')
  const [discount, setDiscount] = useState('')
  const [mode, setMode] = useState('CASH')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [idem] = useState(uuid)
  const [receipts, setReceipts] = useState<Row[] | null>(null)

  useEffect(() => {
    list<Invoice>('/customer-invoices/', { customer_id: customer.value, open: 1, ordering: 'invoice_date', page_size: 200 })
      .then((r) => { setInvoices(r); setAmount(String(r2(r.reduce((t, i) => t + Number(i.balance), 0)))) })
      .catch((e) => { setError(errorText(e)); setInvoices([]) })
  }, [customer.value])

  const chosen = useMemo(() => (invoices ?? []).filter((i) => !picked.length || picked.includes(i.invoice_id)), [invoices, picked])
  const due = r2(chosen.reduce((t, i) => t + Number(i.balance), 0))
  const toggle = (id: number) => setPicked((p) => {
    const next = p.includes(id) ? p.filter((x) => x !== id) : [...p, id]
    const sel = (invoices ?? []).filter((i) => !next.length || next.includes(i.invoice_id))
    setAmount(String(Math.max(0, r2(sel.reduce((t, i) => t + Number(i.balance), 0) - Number(discount || 0)))))
    return next
  })

  const submit = async () => {
    const n = Number(amount || 0)
    const d = Number(discount || 0)
    if (n < 0 || d < 0) return setError('Amount and discount cannot be negative.')
    if (!(n + d > 0)) return setError('Enter the amount received or a discount.')
    if (n + d > due + 0.001) return setError(`Only ${money(due)} is due on the chosen invoices.`)
    setBusy(true); setError('')
    try {
      const r = await http.post<{ collections: Row[] }>('/customer-invoices/collect/', {
        customer_id: customer.value, amount: n, discount: d, tran_type: mode, tran_ref: ref.trim() || null, invoice_ids: picked, idempotency_key: idem })
      setReceipts(r.collections); toast.ok(`Collected ${money(n)}${d > 0 ? ` · discount ${money(d)}` : ''} from ${customer.label.split(' · ')[0]}`)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  if (receipts) {
    return (
      <Sheet title="Payment received" onClose={onDone} footer={<Button size="lg" block onClick={onDone}>Done</Button>}>
        <div className="done"><HandCoins size={48} className="ok-icon" /><h3>{money(amount || 0)}</h3><span className="muted">{customer.label} · {label(mode)}{Number(discount) > 0 ? ` · discount ${money(discount)}` : ''}</span></div>
        <div className="sub-list">{receipts.map((c) => (
          <div key={c.collection_id} className="row small"><span>{c.receipt_no}</span><span className="muted">{c.order_no}{Number(c.discount_amount) > 0 ? ` · disc ${money(c.discount_amount)}` : ''}</span><span className="grow" /><b>{money(c.collected_amount)}</b>
            <PrintButton url={`/collections/${c.collection_id}/receipt/`} size="sm" variant="ghost">Print</PrintButton>
            <WhatsAppButton url={`/collections/${c.collection_id}/whatsapp/`} size="sm" variant="ghost">WhatsApp</WhatsAppButton></div>
        ))}</div>
      </Sheet>
    )
  }
  return (
    <Sheet wide title={`Customer collection · ${customer.label}`} onClose={onClose}
      footer={can('/customer-collections', 'add') && invoices?.length ? <Button size="lg" block variant="success" loading={busy} onClick={submit}>Collect {money(amount || 0)}{Number(discount) > 0 ? ` + discount ${money(discount)}` : ''}</Button> : undefined}>
      {invoices === null ? <Spinner /> : !invoices.length ? <Empty title="No credit due" text="This customer has no open credit invoices." /> : (
        <div className="form">
          <span className="muted small">Tick invoices to settle only those; otherwise the oldest are settled first.</span>
          <div className="table-wrap"><table className="table">
            <thead><tr><th /><th>Invoice</th><th>Order</th><th className="num">Amount</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
            <tbody>{invoices.map((i) => (
              <tr key={i.invoice_id} onClick={() => toggle(i.invoice_id)}>
                <td><input type="checkbox" checked={picked.includes(i.invoice_id)} readOnly aria-label={`Settle ${i.invoice_no}`} /></td>
                <td><b>{i.invoice_no}</b><div className="muted small">{date(i.invoice_date)}</div></td><td>{i.order_no}</td>
                <td className="num">{money(i.invoice_amount)}</td><td className="num">{money(i.paid_amount)}</td><td className="num"><b className="due">{money(i.balance)}</b></td>
              </tr>
            ))}</tbody>
          </table></div>
          <Field label={`Amount received (due ${money(due)})`}><input className="input input-xl" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Discount" hint="Lowers what is due; the amount is set to what is left">
            <input className="input" inputMode="decimal" placeholder="0.00" value={discount} onChange={(e) => {
              const d = e.target.value; setDiscount(d)
              setAmount(String(Math.max(0, r2(due - Number(d || 0)))))
            }} /></Field>
          <Field label="Mode"><Chips value={mode} options={PAY_MODES} onChange={setMode} render={label} /></Field>
          {mode !== 'CASH' && <Field label="Reference"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Card / Farwan / cheque ref" /></Field>}
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  )
}

/* ================================================================== House driver commission */
interface HouseDriver { customer_id: number; customer_name: string; mobile: string; pending_orders: number; pending_amount: number; last_upto_order_id: number | null; commission_given: number; orders_commissioned: number }

export function DriverCommissions() {
  const [tab, setTab] = useState<'drivers' | 'history'>('drivers')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<HouseDriver[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<HouseDriver | null>(null)
  const load = useCallback(() => {
    setError(''); setRows(null)
    http.get<HouseDriver[]>('/driver-commissions/drivers/', { search: q.trim() || undefined }).then(setRows).catch((e) => { setError(errorText(e)); setRows([]) })
  }, [q])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  return (
    <div className="page">
      <div className="page-head"><h1>House driver commission</h1></div>
      <Tabs value={tab} tabs={[{ key: 'drivers', label: 'House drivers' }, { key: 'history', label: 'Commission given' }]} onChange={setTab} />
      {tab === 'history' ? <CommissionHistory /> : (
        <>
          <div className="page-top"><SearchBox value={q} onChange={setQ} placeholder="Name or mobile" /><button className="icon-btn" onClick={load} aria-label="Refresh"><RefreshCw size={18} /></button></div>
          {error && <div className="form-error">{error}</div>}
          {rows === null ? <Spinner /> : !rows.length ? <Empty icon={<Percent size={30} />} title="No house drivers" text="Set a customer's nature to House driver on the Customers screen." /> : (
            <div className="cards">
              {rows.map((d) => (
                <button key={d.customer_id} className="card order-card" onClick={() => setOpen(d)}>
                  <div className="row"><b>{d.customer_name}</b><span className="muted small">{d.mobile}</span><span className="grow" />
                    {d.pending_orders ? <Pill value={`${d.pending_orders} NEW`} tone="assigned" /> : <Pill value="UP_TO_DATE" tone="paid" />}</div>
                  <div className="row small muted"><span>Since last commission: {d.pending_orders} orders · {money(d.pending_amount)}</span><span className="grow" />
                    <span>Given {money(d.commission_given)} for {d.orders_commissioned} orders{d.last_upto_order_id ? ` (up to order #${d.last_upto_order_id})` : ''}</span></div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {open && <CommissionSheet driver={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load() }} />}
    </div>
  )
}

function CommissionSheet({ driver, onClose, onDone }: { driver: HouseDriver; onClose: () => void; onDone: () => void }) {
  const { can } = useAuth()
  const toast = useToast()
  const [orders, setOrders] = useState<Row[] | null>(null)
  const [upto, setUpto] = useState<number | null>(null)
  const [percent, setPercent] = useState('')
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState('CASH')
  const [ref, setRef] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    http.get<{ orders: Row[] }>('/driver-commissions/orders/', { customer_id: driver.customer_id })
      .then((r) => { setOrders(r.orders); setUpto(r.orders.at(-1)?.order_id ?? null) }).catch((e) => { setError(errorText(e)); setOrders([]) })
  }, [driver.customer_id])
  const covered = (orders ?? []).filter((o) => upto !== null && o.order_id <= upto)
  const base = r2(covered.reduce((t, o) => t + Number(o.total_due), 0))
  const setPct = (v: string) => { setPercent(v); if (v !== '' && !Number.isNaN(Number(v))) setAmount(String(r2((base * Number(v)) / 100))) }
  useEffect(() => { if (percent !== '') setAmount(String(r2((base * Number(percent)) / 100))) }, [base]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!covered.length) return setError('No orders to give commission for.')
    if (!(Number(amount) > 0)) return setError('Enter the commission amount.')
    setBusy(true); setError('')
    try {
      const c = await http.post<Row>('/driver-commissions/', { customer_id: driver.customer_id, upto_order_id: upto, commission_amount: Number(amount),
        commission_percent: percent === '' ? null : Number(percent), tran_type: mode, tran_ref: ref.trim() || null, notes: notes.trim() || null })
      toast.ok(`${c.voucher_no}: ${money(c.commission_amount)} for ${c.order_count} orders`); onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Sheet wide title={`Commission · ${driver.customer_name}`} onClose={onClose}
      footer={can('/driver-commissions', 'add') && covered.length ? <Button size="lg" block loading={busy} onClick={submit}>Give {money(amount || 0)} for {covered.length} orders</Button> : undefined}>
      {orders === null ? <Spinner /> : !orders.length ? <Empty title="Nothing new" text={`Commission is already given up to order #${driver.last_upto_order_id ?? '—'}.`} /> : (
        <div className="form">
          <span className="muted small">Orders since the last commission. Tap an order to give commission up to that order (the rest wait for the next time).</span>
          <div className="table-wrap"><table className="table">
            <thead><tr><th /><th>Order</th><th>Date</th><th>Status</th><th className="num">Amount</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.order_id} onClick={() => setUpto(o.order_id)} className={upto !== null && o.order_id <= upto ? '' : 'muted'}>
                <td><input type="checkbox" checked={upto !== null && o.order_id <= upto} readOnly aria-label={`Include ${o.order_no}`} /></td>
                <td><b>{o.order_no}</b></td><td>{date(o.order_date)}</td><td><Pill value={o.status} /></td><td className="num">{money(o.total_due)}</td>
              </tr>
            ))}</tbody>
          </table></div>
          <div className="ok-box">Up to <b>{covered.at(-1)?.order_no ?? '—'}</b>: {covered.length} orders worth <b>{money(base)}</b></div>
          <div className="two">
            <Field label="Commission %"><input className="input" inputMode="decimal" value={percent} placeholder="optional" onChange={(e) => setPct(e.target.value)} /></Field>
            <Field label="Commission amount *"><input className="input input-xl" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setPercent('') }} /></Field>
          </div>
          <Field label="Paid by"><Chips value={mode} options={PAY_MODES} onChange={setMode} render={label} /></Field>
          {mode !== 'CASH' && <Field label="Reference"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></Field>}
          <Field label="Notes"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  )
}

function CommissionHistory() {
  const { can } = useAuth()
  const toast = useToast()
  const [rows, setRows] = useState<Row[] | null>(null)
  const load = useCallback(() => { setRows(null); list<Row>('/driver-commissions/', { ordering: '-commission_id', page_size: 100 }).then(setRows).catch(() => setRows([])) }, [])
  useEffect(load, [load])
  const voidIt = async (r: Row) => {
    if (!window.confirm(`Void ${r.voucher_no} (${money(r.commission_amount)})? Its orders become due for commission again.`)) return
    try { await http.del(`/driver-commissions/${r.commission_id}/`); toast.ok(`${r.voucher_no} voided`); load() } catch (e) { toast.err(e) }
  }
  if (rows === null) return <Spinner />
  if (!rows.length) return <Empty title="No commission given yet" />
  return (
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Voucher</th><th>House driver</th><th>Orders</th><th className="num">Order value</th><th className="num">Commission</th><th>Mode</th><th /></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.commission_id} className={r.active ? '' : 'muted'}>
          <td><b>{r.voucher_no}</b><div className="muted small">{date(r.commission_date)}</div></td><td>{r.customer_name}</td>
          <td>{r.order_count} orders<div className="muted small">#{r.from_order_id} – #{r.upto_order_id}</div></td>
          <td className="num">{money(r.order_amount)}</td><td className="num"><b>{money(r.commission_amount)}</b>{r.commission_percent ? <div className="muted small">{Number(r.commission_percent)}%</div> : null}</td>
          <td>{label(r.tran_type)}{r.tran_ref ? ` · ${r.tran_ref}` : ''}</td>
          <td>{!r.active ? <Pill value="VOID" tone="cancelled" /> : can('/driver-commissions', 'delete') && <button className="icon-btn" onClick={() => voidIt(r)} aria-label={`Void ${r.voucher_no}`}><Trash2 size={16} /></button>}</td>
        </tr>
      ))}</tbody>
    </table></div>
  )
}

/* ================================================================== pickup reminders */
interface Reminder { booking_id: number; customer_name: string; booking_date: string; booking_time: string; status: string; pickup_address: string | null; landmark: string | null; driver_name: string | null; minutes: number; overdue: boolean }
const POLL_MS = 60_000
const LEAD_MIN = 30
const SEEN = 'pos.pickup-reminders'

const span = (m: number) => (m >= 2880 ? `${Math.floor(m / 1440)} days` : m >= 120 ? `${Math.round(m / 60)} h` : `${m} min`)
const when = (r: Reminder) => (r.overdue ? `${span(Math.abs(r.minutes))} late` : r.minutes <= 0 ? 'now' : `in ${r.minutes} min`)

/** Polls pickups that are due within 30 minutes or overdue and not picked up yet: a bar on every screen,
 *  a toast, and a device notification (when allowed) once per booking when it becomes due and when it is overdue. */
export function PickupReminders() {
  const { can, mode } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const endpoint = mode === 'driver' ? (can('/pickups') ? '/pickups/reminders/' : null) : (can('/bookings') ? '/bookings/reminders/' : can('/pickups') ? '/pickups/reminders/' : null)
  const [items, setItems] = useState<Reminder[]>([])
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState('')
  const toastRef = useRef(toast); toastRef.current = toast

  useEffect(() => {
    if (!endpoint) return
    let stop = false
    const tick = () => http.get<{ reminders: Reminder[] }>(endpoint, { lead: LEAD_MIN }).then(({ reminders }) => {
      if (stop) return
      setItems(reminders)
      const seen = new Set<string>(JSON.parse(sessionStorage.getItem(SEEN) ?? '[]'))
      const fresh = reminders.filter((r) => !seen.has(`${r.booking_id}:${r.overdue ? 'late' : 'due'}`))
      if (!fresh.length) return
      fresh.forEach((r) => seen.add(`${r.booking_id}:${r.overdue ? 'late' : 'due'}`))
      sessionStorage.setItem(SEEN, JSON.stringify([...seen].slice(-500)))
      const text = fresh.length === 1 ? `Pickup #${fresh[0].booking_id} ${fresh[0].customer_name} – ${when(fresh[0])}` : `${fresh.length} pickups due or late`
      toastRef.current.ok(text)
      setHidden('')
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification('Pickup reminder', { body: fresh.map((r) => `#${r.booking_id} ${r.customer_name} ${time(r.booking_time)} – ${when(r)}`).join('\n'), tag: 'pickup-reminder' }) } catch { /* not allowed here */ }
      }
    }).catch(() => { /* try again next time */ })
    void tick()
    const t = setInterval(tick, POLL_MS)
    return () => { stop = true; clearInterval(t) }
  }, [endpoint])

  const key = items.map((r) => `${r.booking_id}${r.overdue}`).join(',')
  if (!endpoint || !items.length || hidden === key) return null
  const late = items.filter((r) => r.overdue).length
  const canNotify = 'Notification' in window && Notification.permission === 'default'
  return (
    <div className={`reminder-bar ${late ? 'late' : ''}`} role="status">
      <button className="reminder-main" onClick={() => setOpen((o) => !o)}>
        <BellRing size={18} />
        <span><b>{items.length} pickup{items.length === 1 ? '' : 's'}</b> {late ? `· ${late} late` : 'due soon'} – not picked up yet</span>
      </button>
      {canNotify && <button className="chip chip-sm" onClick={() => Notification.requestPermission()}>Enable alerts</button>}
      <button className="icon-btn" onClick={() => setHidden(key)} aria-label="Hide until something changes"><X size={16} /></button>
      {open && (
        <div className="reminder-list">
          {items.map((r) => (
            <button key={r.booking_id} className="row small reminder-item" onClick={() => { setOpen(false); navigate(r.status === 'ASSIGNED' ? '/pickups' : mode === 'driver' ? '/pickups' : '/assign') }}>
              <b>#{r.booking_id}</b><span className="grow">{r.customer_name}{r.pickup_address ? ` · ${r.pickup_address}` : ''}{r.landmark ? ` · ${r.landmark}` : ''}</span>
              <span className="muted">{date(r.booking_date)} {time(r.booking_time)}</span><Pill value={r.status} /><b className={r.overdue ? 'due' : ''}>{when(r)}</b>
              {r.driver_name && <span className="muted">{r.driver_name}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
