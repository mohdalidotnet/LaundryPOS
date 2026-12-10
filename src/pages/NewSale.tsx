import { ArrowLeft, CalendarDays, CheckCircle2, Minus, Plus, ShoppingBasket, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorText, http, list, uuid } from '../api'
import { CustomerField, type Picked } from '../customer'
import { addDays, date, label, money, PAY_MODES, qty, r2 } from '../format'
import { ItemIcon } from '../icons'
import type { Booking, Order, PriceMatrix } from '../types'
import { Button, Chips, Empty, PrintButton, SearchBox, Sheet, Spinner, useToast, WhatsAppButton } from '../ui'

/** One cart line. An order has one service type (the backend enforces it); changing the service re-prices every line. */
interface Line { item_id: number; nos: number; nosText?: string; rate?: string }

/** Same formula as the backend: base ± service adjustment, then the item's tax.
 *  Dynamic price items use the rate typed on the line (typed) instead of the price list rate. */
function price(m: PriceMatrix, item_id: number, service_id: number, nos: number, typed?: string) {
  const item = m.items.find((i) => i.item_id === item_id)
  const svc = m.services.find((s) => s.service_type_id === service_id)
  const rate = item?.dynamic_price && typed !== undefined ? Number(typed) || 0 : Number(m.rates[`${item_id}-${service_id}`]?.rate ?? 0)
  const base = r2(nos * rate)
  const adj = r2((base * (Number(svc?.extra_percent ?? 0) - Number(svc?.reduction_percent ?? 0))) / 100)
  const tax = r2(((base + adj) * Number(item?.tax_percent ?? 0)) / 100)
  return { rate, cost: r2(base + adj + tax), priced: !!m.rates[`${item_id}-${service_id}`]?.active }
}

const DELIVERY_CHOICES = [[0, 'Today'], [1, 'Tomorrow'], [2, '+2 days'], [3, '+3 days']] as const
const EDITABLE = ['RECEIVED', 'COLLECTED_TAGGED', 'WASHING']

/** New sale, or (with /orders/:id/edit) the order update screen: same layout, items and delivery date only. */
export default function NewSale() {
  const { id } = useParams()
  const editId = id ? Number(id) : null
  const navigate = useNavigate()
  const toast = useToast()
  const [matrix, setMatrix] = useState<PriceMatrix | null>(null)
  const [loadError, setLoadError] = useState('')
  const [serviceId, setServiceId] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [customer, setCustomer] = useState<Picked | null>(null)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [bookingId, setBookingId] = useState<number | null>(null)
  const [deliveryOn, setDeliveryOn] = useState(addDays(2))
  const [paid, setPaid] = useState('')
  const [discount, setDiscount] = useState('')
  const [mode, setMode] = useState('CASH')
  const [ref, setRef] = useState('')
  const [cartOpen, setCartOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Order | null>(null)
  const [idem, setIdem] = useState(uuid)
  const [editing, setEditing] = useState<Order | null>(null)
  const [prev, setPrev] = useState<{ count: number; total: number } | null>(null)

  useEffect(() => {
    http.get<PriceMatrix>('/prices/matrix/').then((m) => {
      setMatrix(m)
      const first = m.services.find((s) => m.items.some((i) => m.rates[`${i.item_id}-${s.service_type_id}`]?.active))
      setServiceId((cur) => cur ?? first?.service_type_id ?? null)
    }).catch((e) => setLoadError(errorText(e)))
  }, [])

  // order update: load the order's lines into the cart
  useEffect(() => {
    if (!editId) { setEditing(null); return }
    http.get<Order>(`/orders/${editId}/`).then((o) => {
      setEditing(o)
      setCustomer({ value: o.customer_id, label: `${o.customer_name} · ${o.customer_mobile ?? ''}` })
      setLines((o.details ?? []).map((d) => ({ item_id: d.item_id, nos: Number(d.nos), rate: String(Number(d.unit_price)) })))
      if (o.details?.[0]) setServiceId(o.details[0].service_type_id)
      setDeliveryOn(o.delivery_on ?? addDays(2))
    }).catch((e) => setLoadError(errorText(e)))
  }, [editId])

  // pickup orders: the customer's collected bookings can be linked to the order
  useEffect(() => {
    setBookingId(null)
    if (!customer || editId) { setBookings([]); return }
    list<Booking>('/bookings/', { customer_id: customer.value, status: 'PICKED_UP', page_size: 20 }).then(setBookings).catch(() => setBookings([]))
  }, [customer, editId])

  // previous balance: what the customer still owes on earlier orders, shown as soon as the customer is chosen
  useEffect(() => {
    if (editId) { setPrev(editing?.previous_unpaid ? { count: editing.previous_unpaid.count, total: Number(editing.previous_unpaid.total) } : null); return }
    setPrev(null)
    if (!customer) return
    let live = true
    http.get<{ count: number; total: number }>('/orders/previous-balance/', { customer_id: customer.value })
      .then((r) => { if (live) setPrev({ count: r.count, total: Number(r.total) }) }).catch(() => {})
    return () => { live = false }
  }, [customer, editId, editing])

  const services = useMemo(() => (matrix?.services ?? []).filter((s) => matrix!.items.some((i) => matrix!.rates[`${i.item_id}-${s.service_type_id}`]?.active)), [matrix])
  const items = useMemo(() => {
    if (!matrix || !serviceId) return []
    const needle = q.trim().toLowerCase()
    return matrix.items.filter((i) => matrix.rates[`${i.item_id}-${serviceId}`]?.active)
      .filter((i) => !needle || [i.item_name, i.local_name, i.item_code].some((x) => x?.toLowerCase().includes(needle)))
  }, [matrix, serviceId, q])

  const priced = useMemo(() => (matrix && serviceId ? lines.map((l) => ({ ...l, ...price(matrix, l.item_id, serviceId, l.nos, l.rate), item: matrix.items.find((i) => i.item_id === l.item_id) })) : []), [lines, matrix, serviceId])
  const total = r2(priced.reduce((t, l) => t + l.cost, 0))
  const pieces = r2(lines.reduce((t, l) => t + l.nos, 0))
  const unpriced = priced.filter((l) => !l.priced)

  const add = (item_id: number, by = 1) => setLines((ls) => {
    const found = ls.find((l) => l.item_id === item_id)
    if (!found) {
      if (by <= 0) return ls
      // dynamic price: start from the price list rate (empty when it is 0, so the counter types it)
      const dyn = matrix?.items.find((i) => i.item_id === item_id)?.dynamic_price
      const listRate = Number(matrix?.rates[`${item_id}-${serviceId}`]?.rate ?? 0)
      return [...ls, { item_id, nos: by, ...(dyn ? { rate: listRate > 0 ? String(listRate) : '' } : {}) }]
    }
    const nos = r2(found.nos + by)
    return nos <= 0 ? ls.filter((l) => l !== found) : ls.map((l) => (l === found ? { ...l, nos, nosText: undefined } : l))
  })
  /** decimal quantity: keep what is typed ("1.", "0.5") and use its number */
  const decimal = (v: string) => { const t = v.replace(/[^0-9.]/g, ''); const i = t.indexOf('.'); return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '') }
  // quantity: decimals only for items marked Dynamic sized, whole numbers for the others
  const setNos = (item_id: number, v: string) => { const t = matrix?.items.find((i) => i.item_id === item_id)?.dynamic_sized ? decimal(v) : v.replace(/[^0-9]/g, ''); setLines((ls) => ls.map((x) => (x.item_id === item_id ? { ...x, nos: Number(t) || 0, nosText: t } : x))) }
  const setRate = (item_id: number, v: string) => { const t = decimal(v); setLines((ls) => ls.map((x) => (x.item_id === item_id ? { ...x, rate: t } : x))) }
  const reset = () => { setLines([]); setCustomer(null); setPaid(''); setDiscount(''); setMode('CASH'); setRef(''); setDeliveryOn(addDays(2)); setError(''); setIdem(uuid()); setCartOpen(false) }

  const save = async () => {
    setError('')
    if (!customer) return setError('Choose the customer.')
    if (!lines.length) return setError('Add at least one item.')
    if (lines.some((l) => !(l.nos > 0))) return setError('Every quantity must be more than zero.')
    const notWhole = priced.filter((l) => !Number.isInteger(l.nos) && !l.item?.dynamic_sized)
    if (notWhole.length) return setError(`Quantity of ${notWhole.map((l) => l.item?.item_name ?? `#${l.item_id}`).join(', ')} must be a whole number.`)
    const noRate = priced.filter((l) => l.item?.dynamic_price && !(l.rate > 0))
    if (noRate.length) return setError(`Enter the rate for ${noRate.map((l) => l.item?.item_name ?? `#${l.item_id}`).join(', ')} (dynamic price).`)
    if (unpriced.length) return setError(`No price for ${unpriced.map((l) => l.item?.item_name ?? `#${l.item_id}`).join(', ')} with this service. Remove them or change the service.`)
    const amount = Number(paid || 0)
    const disc = editId ? 0 : Number(discount || 0)
    if (!editId && (amount < 0 || amount > total)) return setError('Paid amount must be between 0 and the total.')
    if (!editId && (disc < 0 || amount + disc > total + 0.001)) return setError('Paid + discount cannot be more than the total.')
    setSaving(true)
    const itemsBody = lines.map((l) => ({ item_id: l.item_id, service_type_id: serviceId, nos: l.nos,
      ...(matrix?.items.find((i) => i.item_id === l.item_id)?.dynamic_price ? { rate: Number(l.rate) || 0 } : {}) }))
    try {
      const order = editId
        ? await http.put<Order>(`/orders/${editId}/items/`, { items: itemsBody, delivery_on: deliveryOn || null })
        : await http.post<Order>('/orders/', {
          customer_id: customer.value, booking_id: bookingId, service_mode: bookingId ? 'PICKUP' : 'WALK_IN',
          delivery_on: deliveryOn || null, idempotency_key: idem, items: itemsBody,
          payment: amount > 0 || disc > 0 ? { amount, discount: disc, tran_type: mode, tran_ref: mode === 'CASH' ? null : ref.trim() } : null,
        })
      setDone(order)
      toast.ok(`Order ${order.order_no} ${editId ? 'updated' : 'saved'}`)
    } catch (e) { setError(errorText(e)) } finally { setSaving(false) }
  }

  if (loadError) return <Empty title={editId ? 'Order not available' : 'Price list not available'} text={loadError} />
  if (!matrix || (editId && !editing)) return <Spinner label="Loading price list…" />
  if (editing && !EDITABLE.includes(editing.status)) {
    return <div className="page"><Empty title={`${editing.order_no} cannot be changed`} text={`Items can be changed only until washing. This order is ${label(editing.status).toLowerCase()}.`} />
      <Button variant="secondary" icon={<ArrowLeft size={18} />} onClick={() => navigate('/orders')}>Back to orders</Button></div>
  }

  const cart = (
    <div className="cart">
      {editing && <div className="edit-banner"><b>Editing {editing.order_no}</b><span className="muted small">Paid {money(editing.advance)} · payments are kept</span></div>}
      <CustomerField value={customer} disabled={!!editId} onChange={(c) => { setCustomer(c); setError('') }} />
      {customer && prev && (prev.total > 0
        ? <div className="warn-box prev-balance" role="status"><span>Previous balance{prev.count > 1 ? ` · ${prev.count} orders` : ''}</span><b>{money(prev.total)}</b></div>
        : <span className="muted small">No previous balance</span>)}
      {!!bookings.length && (
        <div className="booking-link">
          <span className="muted small">Collected pickup:</span>
          <Chips value={String(bookingId ?? '')} options={['', ...bookings.map((b) => String(b.booking_id))]}
            onChange={(v) => setBookingId(v ? Number(v) : null)} render={(v) => (v ? `#${v} · ${date(bookings.find((b) => String(b.booking_id) === v)?.collected_on ?? null)}` : 'Walk-in')} />
        </div>
      )}

      <div className="cart-lines">
        {!priced.length ? <Empty icon={<ShoppingBasket size={26} />} title="Cart is empty" text="Add items from the list." /> : priced.map((l) => (
          <div key={l.item_id} className={`cart-line ${l.priced ? '' : 'warn'}`}>
            <ItemIcon icon={l.item?.icon} name={l.item?.item_name} size={32} />
            <div className="grow"><b>{l.item?.item_name ?? `#${l.item_id}`}</b>
              {l.item?.dynamic_price && l.priced
                ? <label className="rate-edit small"><span className="muted">Rate</span><input inputMode="decimal" placeholder="0.00" value={lines.find((x) => x.item_id === l.item_id)?.rate ?? ''} onChange={(e) => setRate(l.item_id, e.target.value)} aria-label={`${l.item?.item_name} rate`} /></label>
                : <span className="muted small">{l.priced ? money(l.rate) : 'no price for this service'}</span>}</div>
            <div className="stepper">
              <button onClick={() => add(l.item_id, -1)} aria-label="Less"><Minus size={14} /></button>
              <input inputMode={l.item?.dynamic_sized ? 'decimal' : 'numeric'} title={l.item?.dynamic_sized ? 'Dynamic sized: decimals allowed' : 'Whole number'} value={l.nosText ?? String(l.nos)} onChange={(e) => setNos(l.item_id, e.target.value)} aria-label={`${l.item?.item_name} quantity`} />
              <button onClick={() => add(l.item_id, 1)} aria-label="More"><Plus size={14} /></button>
            </div>
            <b className="amount">{money(l.cost)}</b>
            <button className="icon-btn" onClick={() => setLines((ls) => ls.filter((x) => x.item_id !== l.item_id))} aria-label="Remove"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>

      <div className="cart-foot">
        <div className="chips chips-sm">
          {DELIVERY_CHOICES.map(([n, t]) => <button type="button" key={n} className={`chip chip-sm ${deliveryOn === addDays(n) ? 'on' : ''}`} onClick={() => setDeliveryOn(addDays(n))}>{t}</button>)}
          <span className="chip chip-sm chip-date"><CalendarDays size={14} /><input type="date" value={deliveryOn} min={addDays(0)} onChange={(e) => setDeliveryOn(e.target.value)} aria-label="Delivery date" /></span>
        </div>
        {!editId && (
          <div className="pay-grid">
            <div className="input-with-btn">
              <input className="input input-sm" inputMode="decimal" placeholder="Paid now" aria-label="Paid now" value={paid} onChange={(e) => setPaid(e.target.value)} />
              <button type="button" className="chip chip-sm" onClick={() => setPaid(String(Math.max(0, Math.round((total - Number(discount || 0)) * 100) / 100)))}>Full</button>
            </div>
            <input className="input input-sm" inputMode="decimal" placeholder="Discount" aria-label="Discount" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            <div className="chips chips-sm">{PAY_MODES.map((t) => <button type="button" key={t} className={`chip chip-sm ${mode === t ? 'on' : ''}`} onClick={() => setMode(t)}>{label(t)}</button>)}</div>
            {mode !== 'CASH' && <input className="input input-sm" placeholder={`${label(mode)} reference (txn / slip / cheque no.)`} aria-label="Payment reference" value={ref} onChange={(e) => setRef(e.target.value)} />}
          </div>
        )}
        <div className="totals">
          <span>{lines.length} lines · {qty(pieces)} pcs</span>
          {editId ? <span>Was <b>{money(editing?.total_due)}</b></span> : <span>{Number(discount) > 0 && <>Discount {money(discount)} · </>}Balance <b>{money(Math.max(0, total - Number(paid || 0) - Number(discount || 0)))}</b></span>}
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="row">
          {editId && <Button variant="secondary" onClick={() => navigate('/orders')}>Cancel</Button>}
          <Button size="lg" block loading={saving} disabled={!lines.length} onClick={save}>{editId ? 'Update order' : 'Save order'} · {money(total)}</Button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="sale">
      <section className="catalog">
        <div className="catalog-top">
          <SearchBox value={q} onChange={setQ} placeholder="Search item, code or local name" />
          <div className="svc-boxes" role="radiogroup" aria-label="Service type" title="One service per order: changing it re-prices the cart">
            {services.map((s) => (
              <button key={s.service_type_id} role="radio" aria-checked={s.service_type_id === serviceId}
                className={`svc-box ${s.service_type_id === serviceId ? 'on' : ''}`} onClick={() => setServiceId(s.service_type_id)}
                title={[s.service_type_name, s.service_local_name].filter(Boolean).join(' · ')}>
                <span>{s.service_type_name}</span>
              </button>))}
          </div>
        </div>
        {!items.length ? <Empty title="No items" text={q ? 'Nothing matches the search.' : 'No prices for this service.'} /> : (
          <div className="boxes-scroll" aria-label="Item price list">
          <div className="boxes">
            {items.map((i) => {
              const n = lines.find((l) => l.item_id === i.item_id)?.nos
              return (
                <div key={i.item_id} className={`box ${n ? 'in-cart' : ''}`}>
                  <button className="box-tap" onClick={() => add(i.item_id)} aria-label={`Add ${i.item_name}`}>
                    <ItemIcon icon={i.icon} name={i.item_name} size={44} />
                    <b>{i.item_name}</b>
                    {i.local_name && <span className="muted small">{i.local_name}</span>}
                    <span className="box-price">{i.dynamic_price && !Number(matrix.rates[`${i.item_id}-${serviceId}`]?.rate) ? 'Dynamic' : money(matrix.rates[`${i.item_id}-${serviceId}`]?.rate)}</span>
                  </button>
                  {n ? (
                    <div className="box-qty">
                      <button onClick={() => add(i.item_id, -1)} aria-label={`Less ${i.item_name}`}><Minus size={13} /></button>
                      <span>{qty(n)}</span>
                      <button onClick={() => add(i.item_id, 1)} aria-label={`More ${i.item_name}`}><Plus size={13} /></button>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
          </div>
        )}
      </section>

      <aside className="cart-panel">{cart}</aside>

      {/* phones: sticky cart bar, the cart opens as a sheet */}
      <button className="cart-bar" onClick={() => setCartOpen(true)}>
        <ShoppingBasket size={20} /><span>{lines.length ? `${qty(pieces)} pcs` : 'Cart empty'}</span><b>{money(total)}</b><span className="cart-bar-go">{editId ? 'Review' : 'Checkout'}</span>
      </button>
      {cartOpen && <Sheet title={editId ? 'Update order' : 'Checkout'} onClose={() => setCartOpen(false)}>{cart}</Sheet>}

      {done && (
        <Sheet title={editId ? 'Order updated' : 'Order saved'} onClose={() => { setDone(null); if (editId) navigate('/orders'); else reset() }}
          footer={<><PrintButton url={`/orders/${done.order_id}/receipt/`} size="lg" block />
            <WhatsAppButton url={`/orders/${done.order_id}/whatsapp/`} size="lg" block />
            <Button size="lg" block onClick={() => { setDone(null); if (editId) navigate('/orders'); else reset() }}>{editId ? 'Back to orders' : 'New sale'}</Button></>}>
          <div className="done">
            <CheckCircle2 size={56} className="ok-icon" />
            <h3>{done.order_no}</h3>
            <span className="muted">Tag {done.tag_code} · {done.customer_name}</span>
            <dl className="kv">
              <dt>Total</dt><dd>{money(done.total_due)}</dd>
              {(() => { const d = (done.collections ?? []).filter((c) => c.active).reduce((s, c) => s + Number(c.discount_amount || 0), 0)
                return d > 0 ? <><dt>Discount</dt><dd>{money(d)}</dd></> : null })()}
              <dt>Paid</dt><dd>{money(done.advance)}</dd>
              <dt>Balance</dt><dd><b>{money(done.balance)}</b></dd>
              {Number(done.previous_unpaid?.total ?? 0) > 0 && <><dt>Previous balance</dt><dd className="due"><b>{money(done.previous_unpaid!.total)}</b></dd></>}
              <dt>Delivery</dt><dd>{date(done.delivery_on)}</dd>
            </dl>
          </div>
        </Sheet>
      )}
    </div>
  )
}
