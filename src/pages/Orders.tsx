import { ArrowRight, HandCoins, PackageCheck, Pencil, RefreshCw, Search, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import { errorText, http, list, uuid } from '../api'
import { useAuth } from '../auth'
import { date, label, money, nowTime, PAY_MODES, qty, today, TRAN_TYPES } from '../format'
import type { Order } from '../types'
import { Button, Chips, Empty, Field, Pill, PrintButton, Sheet, Spinner, useLookup, useToast, WhatsAppButton } from '../ui'

const FILTERS = {
  open: { label: 'In process', params: {} },
  ready: { label: 'Ready', params: { status: 'READY_TO_DELIVER' } },
  unpaid: { label: 'Unpaid', params: { payment_status: 'UNPAID' } },
  partial: { label: 'Part paid', params: { payment_status: 'PARTIAL' } },
  today: { label: 'Today', params: { order_date_from: today(), order_date_to: today() } },
  all: { label: 'All', params: {} },
} as const
type FilterKey = keyof typeof FILTERS
const CLOSED = ['DELIVERED', 'CANCELLED']
const EDITABLE = ['RECEIVED', 'COLLECTED_TAGGED', 'WASHING']

export default function Orders() {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<FilterKey>('open')
  const [rows, setRows] = useState<Order[] | null>(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)

  const load = useCallback(() => {
    setError('')
    list<Order>('/orders/', { search: q.trim() || undefined, ordering: '-order_id', page_size: 60, ...FILTERS[filter].params })
      .then((r) => setRows(filter === 'open' ? r.filter((o) => !CLOSED.includes(o.status)) : r))
      .catch((e) => { setError(errorText(e)); setRows([]) })
  }, [q, filter])

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])

  return (
    <div className="page">
      <div className="page-top">
        <div className="search"><Search size={18} /><input placeholder="Order no, tag, name or mobile" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear"><X size={16} /></button>}</div>
        <button className="icon-btn" onClick={() => { setRows(null); load() }} aria-label="Refresh"><RefreshCw size={18} /></button>
      </div>
      <div className="chips scroll-x">{(Object.keys(FILTERS) as FilterKey[]).map((k) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{FILTERS[k].label}</button>)}</div>
      {error && <div className="form-error">{error}</div>}
      {rows === null ? <Spinner /> : !rows.length ? <Empty title="No orders" text="Try another filter or search." /> : (
        <div className="cards">
          {rows.map((o) => (
            <button key={o.order_id} className="card order-card" onClick={() => setOpenId(o.order_id)}>
              <div className="row"><b>{o.order_no}</b><span className="muted small">Tag {o.tag_code}</span><span className="grow" /><Pill value={o.status} /></div>
              <div className="row"><span className="grow">{o.customer_name}{o.customer_mobile ? ` · ${o.customer_mobile}` : ''}</span></div>
              <div className="row small muted"><span>{date(o.order_date)} → {date(o.delivery_on)}</span><span className="grow" />
                <span>Total {money(o.total_due)}</span>{Number(o.balance) > 0 && <b className="due">Due {money(o.balance)}</b>}</div>
            </button>
          ))}
        </div>
      )}
      {openId && <OrderSheet orderId={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}

const FLOW = ['COLLECTED_TAGGED', 'WASHING', 'IRONING', 'READY_TO_DELIVER', 'PAYMENTS_DONE']
const nextStatus = (s: string) => {
  const at = s === 'RECEIVED' ? 0 : FLOW.indexOf(s)
  return at >= 0 && at < FLOW.indexOf('READY_TO_DELIVER') ? FLOW[at + 1] : null
}

/** One order: lines, payments and the counter actions (status, collect, hand over, print). */
export function OrderSheet({ orderId, onClose, onChanged }: { orderId: number; onClose: () => void; onChanged?: () => void }) {
  const { can } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [order, setOrder] = useState<Order | null>(null)
  const [panel, setPanel] = useState<'collect' | 'handover' | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => http.get<Order>(`/orders/${orderId}/`).then(setOrder).catch((e) => { toast.err(e); onClose() }), [orderId, toast, onClose])
  useEffect(() => { void load() }, [load])

  const changed = (o?: Order) => { if (o) setOrder(o); else void load(); onChanged?.() }

  const advance = async (status: string) => {
    setBusy(true)
    try { changed(await http.post<Order>(`/orders/${orderId}/status/`, { status })); toast.ok(`Marked ${label(status).toLowerCase()}`) }
    catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  if (!order) return <Sheet title="Order" onClose={onClose}><Spinner /></Sheet>
  const next = nextStatus(order.status)
  const closed = CLOSED.includes(order.status)
  const ready = ['READY_TO_DELIVER', 'PAYMENTS_DONE'].includes(order.status)
  const lastPayment = order.collections?.filter((c) => c.active).at(-1)

  return (
    <Sheet wide title={<>{order.order_no} <Pill value={order.status} /></>} onClose={onClose}
      footer={
        <div className="action-grid">
          <PrintButton url={`/orders/${order.order_id}/receipt/`} size="lg" />
          <WhatsAppButton url={`/orders/${order.order_id}/whatsapp/`} size="lg" />
          {Number(order.balance) > 0 && !closed && can('/orders', 'add') && <Button size="lg" variant="success" icon={<HandCoins size={18} />} onClick={() => setPanel('collect')}>Collect {money(order.balance)}</Button>}
          {next && can('/orders', 'edit') && <Button size="lg" variant="secondary" icon={<ArrowRight size={18} />} loading={busy} onClick={() => advance(next)}>{label(next)}</Button>}
          {EDITABLE.includes(order.status) && can('/orders', 'edit') && <Button size="lg" variant="secondary" icon={<Pencil size={18} />} onClick={() => navigate(`/orders/${order.order_id}/edit`)}>Edit items</Button>}
          {ready && can('/deliveries', 'add') && <Button size="lg" icon={<PackageCheck size={18} />} onClick={() => setPanel('handover')}>Deliver</Button>}
        </div>
      }>
      <div className="order-head">
        <div><b>{order.customer_name}</b><span className="muted">{order.customer_mobile}</span></div>
        <div className="muted small">Tag {order.tag_code} · {date(order.order_date)} → {date(order.delivery_on)} · {label(order.service_mode)}</div>
      </div>
      <table className="lines">
        <tbody>
          {order.details?.map((d) => (
            <tr key={d.order_det_id}><td><b>{d.item_name}</b><div className="muted small">{d.service_name}</div></td><td className="num">{qty(d.nos)} × {money(d.unit_price)}</td><td className="num"><b>{money(d.cost)}</b></td></tr>
          ))}
        </tbody>
      </table>
      <dl className="kv totals-kv">
        <dt>Total</dt><dd>{money(order.total_due)}</dd>
        <dt>Paid</dt><dd>{money(order.advance)}</dd>
        <dt>Balance</dt><dd><b className={Number(order.balance) > 0 ? 'due' : ''}>{money(order.balance)}</b></dd>
        {order.status !== 'CANCELLED' && !!order.previous_unpaid?.count && <>
          <dt>Previous balance ({order.previous_unpaid.count} order{order.previous_unpaid.count === 1 ? '' : 's'})</dt>
          <dd><b className="due">{money(order.previous_unpaid.total)}</b></dd>
          <dt><b>Total outstanding</b></dt><dd><b className="due">{money(Math.max(Number(order.balance), 0) + Number(order.previous_unpaid.total))}</b></dd>
        </>}
      </dl>
      {order.status !== 'CANCELLED' && !!order.previous_unpaid?.count && <div className="muted small">Previous unpaid: {order.previous_unpaid.orders.map((p) => `${p.order_no} (${money(p.balance)})`).join(', ')}</div>}
      {order.credit_invoice && <div className="warn-box small">On credit · {order.credit_invoice.invoice_no} · due {money(order.credit_invoice.balance)} – collect it on <b>Customer collection</b>.</div>}
      {!!order.collections?.length && (
        <div className="sub-list">
          <span className="muted small">Payments</span>
          {order.collections.filter((c) => c.active).map((c) => <div key={c.collection_id} className="row small"><span>{c.receipt_no}</span><span className="muted">{date(c.business_date)} · {label(c.tran_type)}{c.tran_ref ? ` · ${c.tran_ref}` : ''}{Number(c.discount_amount) > 0 ? ` · discount ${money(c.discount_amount)}` : ''}</span><span className="grow" /><b>{money(c.collected_amount)}</b></div>)}
          {lastPayment && <PrintButton url={`/collections/${lastPayment.collection_id}/receipt/`} size="sm" variant="ghost">Print invoice receipt</PrintButton>}
          {lastPayment && <WhatsAppButton url={`/collections/${lastPayment.collection_id}/whatsapp/`} size="sm" variant="ghost">Invoice receipt on WhatsApp</WhatsAppButton>}
        </div>
      )}
      {panel === 'collect' && <CollectSheet order={order} onClose={() => setPanel(null)} onDone={(o) => { setPanel(null); changed(o) }} />}
      {panel === 'handover' && <HandoverSheet order={order} onClose={() => setPanel(null)} onDone={() => { setPanel(null); changed() }} />}
    </Sheet>
  )
}

/** Take a payment against an order. Counter staff post to the order; drivers post a collection. */
export function CollectSheet({ order, onClose, onDone, viaCollections }: { order: Order; onClose: () => void; onDone: (o?: Order) => void; viaCollections?: boolean }) {
  const toast = useToast()
  const [amount, setAmount] = useState(String(order.balance))
  const [discount, setDiscount] = useState('')
  const [mode, setMode] = useState('CASH')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [idem] = useState(uuid)
  const [receiptId, setReceiptId] = useState<number | null>(null)
  const [creditNo, setCreditNo] = useState<string | null>(null)
  // Credit: the customer does not pay now; the balance goes on their account (once per order)
  const modes = order.credit_invoice ? PAY_MODES : TRAN_TYPES
  const credit = mode === 'CREDIT'

  const putOnCredit = async () => {
    setBusy(true); setError('')
    try {
      const no = viaCollections
        ? (await http.post<{ invoice_no: string }>('/collections/credit/', { order_id: order.order_id })).invoice_no
        : (await http.post<Order>(`/orders/${order.order_id}/credit/`, {})).credit_invoice?.invoice_no ?? ''
      setCreditNo(no); toast.ok(`${money(order.balance)} put on credit`)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  const submit = async () => {
    if (credit) return putOnCredit()
    const n = Number(amount || 0)
    const d = Number(discount || 0)
    if (n < 0 || d < 0) return setError('Amount and discount cannot be negative.')
    if (!(n + d > 0)) return setError('Enter the amount received or a discount.')
    if (n + d > Number(order.balance) + 0.001) return setError(`Amount + discount exceed the balance of ${money(order.balance)}.`)
    setBusy(true); setError('')
    try {
      const body = { amount: n, discount: d, tran_type: mode, tran_ref: ref.trim() || null, idempotency_key: idem }
      if (viaCollections) {
        const c = await http.post<{ collection_id: number }>('/collections/', { ...body, order_id: order.order_id })
        setReceiptId(c.collection_id)
      } else {
        const o = await http.post<Order>(`/orders/${order.order_id}/collect/`, body)
        setReceiptId(o.collections?.filter((c) => c.active).at(-1)?.collection_id ?? 0)
      }
      toast.ok(`Collected ${money(n)}${d > 0 ? ` · discount ${money(d)}` : ''}`)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  if (creditNo !== null) {
    return (
      <Sheet title="Put on credit" onClose={() => onDone()} footer={<Button size="lg" block onClick={() => onDone()}>Done</Button>}>
        <div className="done"><HandCoins size={48} className="ok-icon" /><h3>{money(order.balance)}</h3><span className="muted">{order.order_no} · on credit {creditNo}</span>
          <span className="muted small">Collect it later on Customer collection.</span></div>
      </Sheet>
    )
  }
  if (receiptId !== null) {
    return (
      <Sheet title="Payment received" onClose={() => onDone()}
        footer={<>{receiptId > 0 && <PrintButton url={`/collections/${receiptId}/receipt/`} size="lg" block />}{receiptId > 0 && <WhatsAppButton url={`/collections/${receiptId}/whatsapp/`} size="lg" block />}<Button size="lg" block onClick={() => onDone()}>Done</Button></>}>
        <div className="done"><HandCoins size={48} className="ok-icon" /><h3>{money(amount || 0)}</h3><span className="muted">{order.order_no} · {label(mode)}{Number(discount) > 0 ? ` · discount ${money(discount)}` : ''}</span></div>
      </Sheet>
    )
  }
  return (
    <Sheet title={`Collect · ${order.order_no}`} onClose={onClose}
      footer={<Button size="lg" block variant={credit ? 'secondary' : 'success'} loading={busy} onClick={submit}>{credit ? `Put ${money(order.balance)} on credit` : `Collect ${money(amount || 0)}${Number(discount) > 0 ? ` + discount ${money(discount)}` : ''}`}</Button>}>
      <div className="form">
        {!credit && <Field label={`Amount (balance ${money(order.balance)})`}><input className="input input-xl" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>}
        {!credit && <Field label="Discount" hint="Lowers the balance; the amount is set to what is left">
          <input className="input" inputMode="decimal" placeholder="0.00" value={discount} onChange={(e) => {
            const d = e.target.value; setDiscount(d)
            setAmount(String(Math.max(0, Math.round((Number(order.balance) - Number(d || 0)) * 100) / 100)))
          }} /></Field>}
        <Field label="Mode"><Chips value={mode} options={modes} onChange={setMode} render={label} /></Field>
        {credit && <div className="warn-box small">The customer pays later: the balance of <b>{money(order.balance)}</b> goes on their account as a credit invoice, collected on <b>Customer collection</b>.</div>}
        {order.credit_invoice && <div className="muted small">Already on credit ({order.credit_invoice.invoice_no}).</div>}
        {mode !== 'CASH' && !credit && <Field label="Reference"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Card / Farwan / cheque ref" /></Field>}
        {error && <div className="form-error">{error}</div>}
      </div>
    </Sheet>
  )
}

/** Deliver a ready order: hand it over at the counter now, or send it out with a driver (the driver completes it). */
function HandoverSheet({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [how, setHow] = useState<'COUNTER' | 'DRIVER'>('COUNTER')
  const [who, setWho] = useState(order.customer_name)
  const [driver, setDriver] = useState('')
  const [vehicle, setVehicle] = useState('')
  const [assignedOn, setAssignedOn] = useState(today())
  const [assignedAt, setAssignedAt] = useState(nowTime())
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const drivers = useLookup(how === 'DRIVER' ? 'drivers' : undefined)
  const vehicles = useLookup(how === 'DRIVER' ? 'vehicles' : undefined)
  const submit = async () => {
    if (how === 'COUNTER' && !who.trim()) return setError('Enter who received the clothes.')
    if (how === 'DRIVER' && !driver) return setError('Choose the driver.')
    if (how === 'DRIVER' && (!assignedOn || !assignedAt)) return setError('Enter the assigned date and time.')
    setBusy(true); setError('')
    try {
      await http.post('/deliveries/', how === 'COUNTER'
        ? { order_id: order.order_id, delivery_status: 'DELIVERED', received_by_name: who.trim(), notes: notes.trim() || null }
        : { order_id: order.order_id, delivery_status: 'PENDING', driver_id: Number(driver), vehicle_id: vehicle ? Number(vehicle) : null,
            assigned_date: assignedOn, assigned_time: assignedAt, notes: notes.trim() || null })
      toast.ok(how === 'COUNTER' ? `${order.order_no} handed over` : `${order.order_no} sent to the driver`); onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Sheet title={`Deliver · ${order.order_no}`} onClose={onClose} footer={<Button size="lg" block loading={busy} onClick={submit}>{how === 'COUNTER' ? 'Confirm hand-over' : 'Send with driver'}</Button>}>
      <div className="form">
        <Chips value={how} options={['COUNTER', 'DRIVER']} onChange={(v) => { setHow(v); setError('') }} render={(v) => (v === 'COUNTER' ? 'At the counter' : 'With a driver')} />
        {Number(order.balance) > 0 && <div className="warn-box">Balance of {money(order.balance)} is still due. {how === 'COUNTER' ? 'Collect it first, or hand over on credit.' : 'The driver can collect it on delivery.'}</div>}
        {how === 'COUNTER' ? <Field label="Received by"><input className="input" value={who} onChange={(e) => setWho(e.target.value)} /></Field> : (
          <div className="two">
            <Field label="Driver *"><select className="input" value={driver} onChange={(e) => setDriver(e.target.value)}><option value="">Choose…</option>{drivers.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></Field>
            <Field label="Vehicle"><select className="input" value={vehicle} onChange={(e) => setVehicle(e.target.value)}><option value="">—</option>{vehicles.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></Field>
            <Field label="Assigned date *"><input type="date" className="input" value={assignedOn} min={order.order_date} onChange={(e) => setAssignedOn(e.target.value)} /></Field>
            <Field label="Assigned time *"><input type="time" className="input" value={assignedAt} onChange={(e) => setAssignedAt(e.target.value)} /></Field>
          </div>
        )}
        <Field label="Notes"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {error && <div className="form-error">{error}</div>}
      </div>
    </Sheet>
  )
}
