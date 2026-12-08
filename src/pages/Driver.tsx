import { CheckCircle2, HandCoins, MapPin, Navigation, PackageCheck, Phone, RefreshCw, Truck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { errorText, http, list } from '../api'
import { useAuth } from '../auth'
import { date, label, localIso, mapsUrl, money, nowTime, time, today } from '../format'
import type { Booking, Customer, Delivery, Order } from '../types'
import { Button, Chips, Empty, Field, Pill, Sheet, Spinner, useToast } from '../ui'
import { CollectSheet } from './Orders'

const fullAddress = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(', ')

/** call=false: no Call button (the Pickup screen has only Map). */
function ContactButtons({ mobile, address, lat, lng, call = true }: { mobile?: string | null; address?: string; lat?: string | null; lng?: string | null; call?: boolean }) {
  return (
    <div className="contact">
      {call && mobile && <a className="btn btn-secondary btn-md" href={`tel:${mobile}`} onClick={(e) => e.stopPropagation()}><Phone size={18} /><span>Call</span></a>}
      {(address || (lat && lng)) && <a className="btn btn-secondary btn-md" href={mapsUrl(address ?? '', lat, lng)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}><Navigation size={18} /><span>Map</span></a>}
    </div>
  )
}

function useList<T>(url: string, params: Record<string, unknown>) {
  const [rows, setRows] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  const key = JSON.stringify(params)
  const load = useCallback(() => {
    setError('')
    list<T>(url, JSON.parse(key)).then(setRows).catch((e) => { setError(errorText(e)); setRows([]) })
  }, [url, key])
  useEffect(() => { setRows(null); load() }, [load])
  return { rows, error, load }
}

/* ------------------------------------------------------------------ pickups */
export function Pickups() {
  const [tab, setTab] = useState<'todo' | 'done'>('todo')
  const { rows, error, load } = useList<Booking>('/pickups/', tab === 'todo'
    ? { status: 'ASSIGNED', ordering: 'booking_date', page_size: 100 }
    : { status: 'PICKED_UP', ordering: '-collected_on', page_size: 30 })
  const [picking, setPicking] = useState<Booking | null>(null)

  return (
    <div className="page">
      <div className="page-top">
        <Chips value={tab} options={['todo', 'done']} onChange={setTab} render={(v) => (v === 'todo' ? 'To collect' : 'Picked up')} />
        <span className="grow" /><button className="icon-btn" onClick={load} aria-label="Refresh"><RefreshCw size={18} /></button>
      </div>
      {error && <div className="form-error">{error}</div>}
      {rows === null ? <Spinner /> : !rows.length ? <Empty icon={<MapPin size={30} />} title={tab === 'todo' ? 'No pickups assigned' : 'Nothing picked up yet'} /> : (
        <div className="cards">
          {rows.map((b) => {
            const address = fullAddress(b.pickup_address, b.landmark)
            return (
              <div key={b.booking_id} className="card">
                <div className="row"><b>{b.customer_name}</b><span className="muted small">#{b.booking_id}</span><span className="grow" /><Pill value={b.status} /></div>
                <div className="row small"><MapPin size={16} /><span className="grow">{address || 'No address'}</span></div>
                <div className="row small muted">
                  {tab === 'todo' ? <span>{date(b.booking_date)} {time(b.booking_time)}</span> : <span>Picked up {date(b.collected_on)} {time(b.collected_time)}{b.pickup_given_by ? ` · from ${b.pickup_given_by}` : ''}</span>}
                </div>
                {b.customer_notes && <div className="note">{b.customer_notes}</div>}
                {tab === 'todo' && (
                  <div className="card-actions">
                    <ContactButtons call={false} address={address} lat={b.customer_latitude} lng={b.customer_longitude} />
                    <Button icon={<CheckCircle2 size={18} />} onClick={() => setPicking(b)}>Picked up</Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {picking && <PickupSheet booking={picking} onClose={() => setPicking(null)} onDone={() => { setPicking(null); load() }} />}
    </div>
  )
}

function PickupSheet({ booking, onClose, onDone }: { booking: Booking; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [givenBy, setGivenBy] = useState(booking.customer_name)
  const [on, setOn] = useState(today())
  const [at, setAt] = useState(nowTime())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    if (!givenBy.trim()) return setError('Enter who handed over the clothes.')
    setBusy(true); setError('')
    try {
      await http.post(`/pickups/${booking.booking_id}/status/`, { status: 'PICKED_UP', collected_on: on, collected_time: at, given_by: givenBy.trim(), note: note.trim() || null })
      toast.ok(`Pickup #${booking.booking_id} collected`); onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Sheet title={`Picked up · ${booking.customer_name}`} onClose={onClose} footer={<Button size="lg" block loading={busy} onClick={submit}>Confirm pickup</Button>}>
      <div className="form">
        <Field label="Handed over by"><input className="input" value={givenBy} onChange={(e) => setGivenBy(e.target.value)} /></Field>
        <div className="two">
          <Field label="Date"><input className="input" type="date" value={on} onChange={(e) => setOn(e.target.value)} /></Field>
          <Field label="Time"><input className="input" type="time" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
        </div>
        <Field label="Note (bags, items…)"><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {error && <div className="form-error">{error}</div>}
      </div>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ deliveries */
export function Deliveries({ embedded }: { embedded?: boolean }) {
  const [tab, setTab] = useState<'active' | 'done'>('active')
  const { rows, error, load } = useList<Delivery>('/deliveries/', tab === 'active'
    ? { active: true, ordering: 'delivery_id', page_size: 100 }
    : { delivery_status: 'DELIVERED', ordering: '-delivered_at', page_size: 30 })
  const shown = tab === 'active' ? rows?.filter((d) => d.delivery_status === 'PENDING' || d.delivery_status === 'OUT_FOR_DELIVERY') ?? null : rows
  const [openId, setOpenId] = useState<number | null>(null)

  return (
    <div className={embedded ? 'stack' : 'page'}>
      <div className="page-top">
        <Chips value={tab} options={['active', 'done']} onChange={setTab} render={(v) => (v === 'active' ? 'To deliver' : 'Delivered')} />
        <span className="grow" /><button className="icon-btn" onClick={load} aria-label="Refresh"><RefreshCw size={18} /></button>
      </div>
      {error && <div className="form-error">{error}</div>}
      {shown === null ? <Spinner /> : !shown.length ? <Empty icon={<Truck size={30} />} title={tab === 'active' ? 'No deliveries to make' : 'Nothing delivered yet'} /> : (
        <div className="cards">
          {shown.map((d) => (
            <button key={d.delivery_id} className="card order-card" onClick={() => setOpenId(d.delivery_id)}>
              <div className="row"><b>{d.order_no}</b><span className="grow" /><Pill value={d.delivery_status} /></div>
              <div className="row"><span className="grow">{d.customer_name}</span>{d.vehicle_no && <span className="muted small">{d.vehicle_no}</span>}</div>
              {d.assigned_date && <div className="row small muted">Assigned {date(d.assigned_date)} {time(d.assigned_time)}{d.driver_name ? ` · ${d.driver_name}` : ''}</div>}
              {tab === 'done' && <div className="row small muted">Delivered {date(d.delivered_at)}{d.received_by_name ? ` · to ${d.received_by_name}` : ''}</div>}
            </button>
          ))}
        </div>
      )}
      {openId && shown && <DeliverySheet delivery={shown.find((d) => d.delivery_id === openId)!} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}

function DeliverySheet({ delivery, onClose, onChanged }: { delivery: Delivery; onClose: () => void; onChanged: () => void }) {
  const { can } = useAuth()
  const toast = useToast()
  const [d, setD] = useState(delivery)
  const [order, setOrder] = useState<Order | null>(null)
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [panel, setPanel] = useState<'collect' | 'deliver' | 'fail' | null>(null)
  const [busy, setBusy] = useState(false)

  const loadOrder = useCallback(() => http.get<Order>(`/orders/${d.order_id}/`).then((o) => {
    setOrder(o)
    return http.get<Customer>(`/customers/${o.customer_id}/`).then(setCustomer).catch(() => setCustomer(null))
  }).catch((e) => toast.err(e)), [d.order_id, toast])
  useEffect(() => { void loadOrder() }, [loadOrder])

  const setStatus = async (body: Record<string, unknown>, done: string) => {
    setBusy(true)
    try { setD(await http.post<Delivery>(`/deliveries/${d.delivery_id}/status/`, body)); toast.ok(done); setPanel(null); onChanged() }
    catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  const finished = d.delivery_status === 'DELIVERED'
  const address = customer ? fullAddress(customer.building_no, customer.street, customer.address, customer.landmark) : ''
  const due = Number(order?.balance ?? 0)

  return (
    <Sheet wide title={<>{d.order_no} <Pill value={d.delivery_status} /></>} onClose={onClose}
      footer={finished ? undefined : (
        <div className="action-grid">
          {d.delivery_status === 'PENDING' && <Button size="lg" variant="secondary" icon={<Truck size={18} />} loading={busy} onClick={() => setStatus({ delivery_status: 'OUT_FOR_DELIVERY' }, 'On the way')}>Start</Button>}
          {due > 0 && can('/collections', 'add') && <Button size="lg" variant="success" icon={<HandCoins size={18} />} onClick={() => setPanel('collect')}>Collect {money(due)}</Button>}
          <Button size="lg" icon={<PackageCheck size={18} />} onClick={() => setPanel('deliver')}>Delivered</Button>
          <Button size="lg" variant="danger" icon={<XCircle size={18} />} onClick={() => setPanel('fail')}>Failed</Button>
        </div>
      )}>
      {!order ? <Spinner /> : (
        <>
          <div className="order-head">
            <div><b>{order.customer_name}</b><span className="muted">{order.customer_mobile}</span></div>
            {address && <div className="row small"><MapPin size={16} /><span>{address}</span></div>}
            <ContactButtons mobile={customer?.mobile ?? order.customer_mobile} address={address} lat={customer?.latitude} lng={customer?.longitude} />
          </div>
          <div className="row small muted">{order.total_item} items · Tag {order.tag_code} · {label(order.status)}{d.assigned_date ? ` · assigned ${date(d.assigned_date)} ${time(d.assigned_time)}` : ''}</div>
          <dl className="kv totals-kv">
            <dt>Total</dt><dd>{money(order.total_due)}</dd>
            <dt>Paid</dt><dd>{money(order.advance)}</dd>
            <dt>To collect</dt><dd><b className={due > 0 ? 'due' : ''}>{money(due)}</b></dd>
          </dl>
          {finished && <div className="ok-box">Delivered {date(d.delivered_at)}{d.received_by_name ? ` to ${d.received_by_name}` : ''}.</div>}
        </>
      )}
      {panel === 'collect' && order && <CollectSheet viaCollections order={order} onClose={() => setPanel(null)} onDone={() => { setPanel(null); void loadOrder() }} />}
      {panel === 'deliver' && order && <DeliverSheet name={order.customer_name} due={due} busy={busy} onClose={() => setPanel(null)}
        onSubmit={(who) => setStatus({ delivery_status: 'DELIVERED', received_by_name: who, delivered_at: localIso() }, `${d.order_no} delivered`)} />}
      {panel === 'fail' && <FailSheet busy={busy} onClose={() => setPanel(null)} onSubmit={(note) => setStatus({ delivery_status: 'FAILED', note }, 'Marked failed')} />}
    </Sheet>
  )
}

function DeliverSheet({ name, due, busy, onClose, onSubmit }: { name: string; due: number; busy: boolean; onClose: () => void; onSubmit: (who: string) => void }) {
  const [who, setWho] = useState(name)
  return (
    <Sheet title="Confirm delivery" onClose={onClose} footer={<Button size="lg" block loading={busy} disabled={!who.trim()} onClick={() => onSubmit(who.trim())}>Delivered</Button>}>
      <div className="form">
        {due > 0 && <div className="warn-box">{money(due)} is still to be collected.</div>}
        <Field label="Received by"><input className="input" value={who} onChange={(e) => setWho(e.target.value)} /></Field>
      </div>
    </Sheet>
  )
}

const FAIL_REASONS = ['Customer not available', 'Wrong address', 'Customer refused', 'Reschedule requested']
function FailSheet({ busy, onClose, onSubmit }: { busy: boolean; onClose: () => void; onSubmit: (note: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <Sheet title="Delivery failed" onClose={onClose} footer={<Button size="lg" variant="danger" block loading={busy} disabled={!note.trim()} onClick={() => onSubmit(note.trim())}>Mark failed</Button>}>
      <div className="form">
        <div className="chips">{FAIL_REASONS.map((r) => <button type="button" key={r} className={`chip ${note === r ? 'on' : ''}`} onClick={() => setNote(r)}>{r}</button>)}</div>
        <Field label="Reason"><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Sheet>
  )
}
