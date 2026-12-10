/* Screen configs for the POS. Field and column names are the database column names (same as the main app). */
import { PayBillsButton } from './pages/SupplierBills'
import { Ban, CheckCircle2, Plus, Trash2, UserCheck, Wand2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { clearLookups, errorText, http } from './api'
import { useAuth } from './auth'
import { addressText, CUSTOMER_NATURES, date, label, mapsUrl, money, PAY_MODES, qty, time, today, TRAN_TYPES } from './format'
import { ItemIcon } from './icons'
import { active, activeCol, dateCol, moneyCol, monthEnd, monthStart, title, type Col, type FieldDef, type ResourceConfig } from './resource'
import type { Row } from './types'
import { Button, Field, Pill, PrintButton, Sheet, useLookup, useToast, WhatsAppButton } from './ui'

const MOBILE: FieldDef['validate'] = (v) => (!v || /^\+?[0-9 ]{7,18}$/.test(String(v)) ? null : 'Enter a valid phone number')
const options = (values: string[]) => values.map((v) => ({ value: v, label: label(v) }))
const pill = (v?: string | null) => (v ? <Pill value={v} /> : '—')
const mapLink = (r: Row, lat = 'latitude', lng = 'longitude') =>
  r[lat] && r[lng] ? <a href={mapsUrl('', r[lat], r[lng])} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Open map</a> : '—'

/* ------------------------------------------------------------------ customers */
export const customersConfig: ResourceConfig = {
  title: 'Customers', singular: 'Customer', endpoint: 'customers', idKey: 'customer_id', screen: '/customers',
  searchPlaceholder: 'Name, mobile, street…',
  columns: [
    { key: 'customer_name', header: 'Customer', primary: true, render: (r) => title(r.customer_name, r.mobile) },
    { key: 'whatsapp_no', header: 'WhatsApp', hideOnPhone: true },
    { key: 'customer_nature', header: 'Type', render: (r) => (r.customer_nature === 'HOUSE_DRIVER' ? <Pill value="HOUSE_DRIVER" tone="assigned" /> : 'Normal') },
    { key: 'street', header: 'Area', render: (r) => [addressText(r), r.landmark].filter(Boolean).join(' · ') || '—' },
    { key: 'latitude', header: 'Location', render: (r) => mapLink(r) },
    activeCol,
  ],
  fields: [
    { name: 'customer_name', label: 'Full name', required: true },
    { name: 'mobile', label: 'Mobile', type: 'tel', required: true, validate: MOBILE },
    { name: 'whatsapp_no', label: 'WhatsApp', type: 'tel', validate: MOBILE },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'customer_nature', label: 'Customer nature', type: 'select', options: CUSTOMER_NATURES, required: true, defaultValue: 'NORMAL',
      help: 'House driver: a driver who brings orders and is given commission' },
    { name: 'building_no', label: 'Building no.' },
    { name: 'street', label: 'Street' },
    { name: 'zone', label: 'Zone' },
    { name: 'landmark', label: 'Landmark' },
    { name: 'pobox', label: 'P.O. Box' },
    { name: 'address', label: 'Address', type: 'textarea' },
    { name: 'location', label: 'Location', type: 'location' },
    active,
  ],
  detail: (r) => [['Mobile', r.mobile], ['Nature', label(r.customer_nature ?? 'NORMAL')], ['WhatsApp', r.whatsapp_no], ['Email', r.email], ['Building', r.building_no], ['Street', r.street], ['Zone', r.zone],
    ['Landmark', r.landmark], ['P.O. Box', r.pobox], ['Address', r.address], ['Location', mapLink(r)], ['Home branch', r.default_inst_name], ['Active', r.active ? 'Yes' : 'No']],
}

/* ------------------------------------------------------------------ bookings */
export const BOOKING_STATUSES = ['REQUESTED', 'CONFIRMED', 'ASSIGNED', 'PICKED_UP', 'CANCELLED']
const bookingCols: Col[] = [
  { key: 'booking_id', header: 'Booking', primary: true, render: (r) => title(`#${r.booking_id} · ${r.customer_name}`, r.customer_mobile) },
  { key: 'booking_date', header: 'Pickup date & time', render: (r) => title(`${date(r.booking_date)} · ${time(r.booking_time)}`,
    r.collected_on ? `Picked up ${date(r.collected_on)} ${time(r.collected_time)}` : undefined) },
  { key: 'pickup_address', header: 'Pickup at', render: (r) => [r.pickup_address, r.landmark].filter(Boolean).join(' · ') || '—' },
  { key: 'driver_name', header: 'Driver', render: (r) => (r.driver_name ? `${r.driver_name}${r.vehicle_no ? ` · ${r.vehicle_no}` : ''}` : '—') },
  { key: 'status', header: 'Status', render: (r) => pill(r.status) },
]
const bookingDetail = (r: Row): [string, ReactNode][] => [
  ['Customer', `${r.customer_name} · ${r.customer_mobile ?? ''}`], ['When', `${date(r.booking_date)} ${time(r.booking_time)}`],
  ['Building', r.building_no], ['Street', r.street], ['Zone', r.zone], ['Landmark', r.landmark],
  ...(!r.building_no && !r.street && !r.zone && r.pickup_address ? [['Address', r.pickup_address] as [string, ReactNode]] : []), ['Location', mapLink(r, 'customer_latitude', 'customer_longitude')], ['Notes', r.customer_notes],
  ['Status', pill(r.status)], ['Driver', r.driver_name], ['Vehicle', r.vehicle_no],
  ['Assigned', r.assigned_date ? `${date(r.assigned_date)} ${time(r.assigned_time)}` : '—'],
  ['Picked up', r.collected_on ? `${date(r.collected_on)} ${time(r.collected_time)}` : '—'], ['Given by', r.pickup_given_by], ['Pickup notes', r.pickup_notes],
]

export const bookingsConfig: ResourceConfig = {
  title: 'Bookings', singular: 'Booking', endpoint: 'bookings', idKey: 'booking_id', screen: '/bookings', canDelete: false,
  createLabel: 'Book pickup', searchPlaceholder: 'Customer, mobile, address…', ordering: '-booking_id',
  chips: { name: 'status', options: options(BOOKING_STATUSES) },
  dateRange: { column: 'booking_date', from: today, to: () => '' },
  columns: bookingCols,
  fields: [
    { name: 'customer_id', label: 'Customer', type: 'customer', required: true, readOnlyOnEdit: true,
      fillFromCustomer: { building_no: 'building_no', street: 'street', zone: 'zone', landmark: 'landmark' } },
    { name: 'booking_date', label: 'Pickup date', type: 'date', required: true, defaultValue: today, validate: (v) => (!v || String(v) >= today() ? null : 'Pickup date cannot be in the past') },
    { name: 'booking_time', label: 'Pickup time', type: 'time', required: true, defaultValue: '10:00' },
    { name: 'building_no', label: 'Building' },
    { name: 'street', label: 'Street' },
    { name: 'zone', label: 'Zone' },
    { name: 'landmark', label: 'Landmark' },
    { name: 'customer_notes', label: 'Notes', type: 'textarea', placeholder: 'e.g. 2 bags, call before coming' },
  ],
  detail: bookingDetail,
  rowActions: (row, reload) => <BookingActions row={row} reload={reload} />,
}

export const assignConfig: ResourceConfig = {
  ...bookingsConfig, title: 'Assign drivers', endpoint: 'assign-drivers', screen: '/assign-drivers',
  canCreate: false, canEdit: false, canDelete: false, ordering: 'booking_date', dateRange: undefined,
  chips: { name: 'status', allLabel: 'All open', options: options(['REQUESTED', 'CONFIRMED', 'ASSIGNED']) },
  rowActions: (row, reload) => <BookingActions row={row} reload={reload} endpoint="assign-drivers" screen="/assign-drivers" only="assign" />,
}

/** Confirm / assign / cancel a booking. Picked up is done on the Pickups screen. */
export function BookingActions({ row, reload, endpoint = 'bookings', screen = '/bookings', only }: { row: Row; reload: () => void; endpoint?: string; screen?: string; only?: 'assign' }) {
  const { can, mode } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const s = String(row.status)
  if (!can(screen, 'edit') || mode === 'driver') return null
  const change = async (status: string, extra: Row = {}) => {
    setBusy(true)
    try { await http.post(`/${endpoint}/${row.booking_id}/status/`, { status, ...extra }); toast.ok(`Booking ${label(status).toLowerCase()}`); setAssigning(false); reload() }
    catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  const open = ['REQUESTED', 'CONFIRMED', 'ASSIGNED'].includes(s)
  return (
    <>
      {!only && s === 'REQUESTED' && <Button size="lg" variant="secondary" icon={<CheckCircle2 size={18} />} loading={busy} onClick={() => change('CONFIRMED')}>Confirm</Button>}
      {open && <Button size="lg" icon={<UserCheck size={18} />} onClick={() => setAssigning(true)}>{s === 'ASSIGNED' ? 'Reassign' : 'Assign driver'}</Button>}
      {!only && open && <Button size="lg" variant="danger" icon={<Ban size={18} />} loading={busy} onClick={() => change('CANCELLED')}>Cancel booking</Button>}
      {assigning && <AssignSheet row={row} busy={busy} onClose={() => setAssigning(false)} onSave={(v) => change('ASSIGNED', v)} />}
    </>
  )
}

function AssignSheet({ row, busy, onClose, onSave }: { row: Row; busy: boolean; onClose: () => void; onSave: (v: Row) => void }) {
  const drivers = useLookup('drivers')
  const vehicles = useLookup('vehicles')
  const [f, setF] = useState({ assigned_driver_id: String(row.assigned_driver_id ?? ''), assigned_vehicle_id: String(row.assigned_vehicle_id ?? ''),
    assigned_date: String(row.booking_date ?? today()), assigned_time: String(row.booking_time ?? '').slice(0, 5), note: '' })
  return (
    <Sheet title={`Assign pickup #${row.booking_id}`} onClose={onClose}
      footer={<Button size="lg" block loading={busy} disabled={!f.assigned_driver_id} onClick={() => onSave({
        ...f, assigned_driver_id: Number(f.assigned_driver_id), assigned_vehicle_id: f.assigned_vehicle_id ? Number(f.assigned_vehicle_id) : null, note: f.note || undefined })}>Assign</Button>}>
      <div className="form form-grid">
        <Field label="Driver *"><select className="input" value={f.assigned_driver_id} onChange={(e) => setF({ ...f, assigned_driver_id: e.target.value })}><option value="">Choose…</option>{drivers.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        <Field label="Vehicle"><select className="input" value={f.assigned_vehicle_id} onChange={(e) => setF({ ...f, assigned_vehicle_id: e.target.value })}><option value="">—</option>{vehicles.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        <Field label="Date"><input type="date" className="input" value={f.assigned_date} onChange={(e) => setF({ ...f, assigned_date: e.target.value })} /></Field>
        <Field label="Time"><input type="time" className="input" value={f.assigned_time} onChange={(e) => setF({ ...f, assigned_time: e.target.value })} /></Field>
        <div className="full"><Field label="Note"><input className="input" value={f.note} placeholder="Defaults to the driver name" onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
      </div>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ deliveries & collections (lists) */
export const deliveriesListConfig: ResourceConfig = {
  title: 'All deliveries', singular: 'Delivery', endpoint: 'deliveries', idKey: 'delivery_id', screen: '/deliveries',
  canCreate: false, canEdit: false, canDelete: false, searchPlaceholder: 'Order no, customer…',
  chips: { name: 'delivery_status', options: options(['PENDING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED']) },
  dateRange: { column: 'created_at', from: monthStart, to: monthEnd },
  columns: [
    { key: 'order_no', header: 'Order', primary: true, render: (r) => title(r.order_no, r.customer_name) },
    { key: 'driver_name', header: 'Driver', render: (r) => title(r.driver_name ?? 'Counter', r.vehicle_no) },
    { key: 'assigned_date', header: 'Assigned', render: (r) => (r.assigned_date ? `${date(r.assigned_date)} ${time(r.assigned_time)}` : '—') },
    { key: 'received_by_name', header: 'Received by' },
    { key: 'delivered_at', header: 'Delivered', render: (r) => (r.delivered_at ? `${date(r.delivered_at)} ${new Date(r.delivered_at).toTimeString().slice(0, 5)}` : '—') },
    { key: 'delivery_status', header: 'Status', render: (r) => pill(r.delivery_status) },
  ],
  fields: [],
}

export const collectionsConfig: ResourceConfig = {
  title: 'Collections', singular: 'Payment', endpoint: 'collections', idKey: 'collection_id', screen: '/collections',
  canCreate: false, canEdit: false, deleteLabel: 'Void', searchPlaceholder: 'Receipt, order no, customer…',
  chips: { name: 'tran_type', options: options(PAY_MODES) },
  columns: [
    { key: 'receipt_no', header: 'Receipt', primary: true, render: (r) => title(r.receipt_no, r.collected_date ? `${date(r.collected_date)} ${new Date(r.collected_date).toTimeString().slice(0, 5)}` : '') },
    { key: 'order_no', header: 'Order', render: (r) => title(r.order_no, r.customer_name) },
    { key: 'tran_type', header: 'Mode', render: (r) => label(r.tran_type) },
    { key: 'tran_ref', header: 'Reference', hideOnPhone: true },
    { key: 'discount_amount', header: 'Discount', align: 'right', render: (r) => (Number(r.discount_amount) > 0 ? money(r.discount_amount) : '—') },
    moneyCol('collected_amount', 'Amount'),
    { key: 'active', header: 'Status', render: (r) => <Pill value={r.active ? 'VALID' : 'VOID'} tone={r.active ? 'paid' : 'cancelled'} /> },
  ],
  fields: [],
  rowActions: (row) => <><PrintButton url={`/collections/${row.collection_id}/receipt/`} size="lg">Print invoice receipt</PrintButton>
    <WhatsAppButton url={`/collections/${row.collection_id}/whatsapp/`} size="lg" /></>,
}

/* ------------------------------------------------------------------ accounts entries */
const cashBook = (endpoint: string, singular: string, idKey: string, sysField: string, manualField: string, dateField: string,
  head: string, headLookup: string, headDesc: string, narration: string, screen: string): ResourceConfig => {
  const voucherField = sysField === 'voucher_no' ? sysField : manualField
  const receiptField = sysField === 'receipt_no' ? sysField : manualField
  return {
    title: `${singular} entries`, singular: `${singular} entry`, endpoint, idKey, screen, searchPlaceholder: 'Voucher, receipt no, narration…',
    chips: { name: 'tran_type', options: options(TRAN_TYPES) },
    dateRange: { column: dateField, from: monthStart, to: today },
    columns: [
      { key: voucherField, header: 'Voucher no', primary: true, render: (r) => title(r[voucherField] || '—', date(r[dateField])) },
      { key: receiptField, header: 'Receipt no', render: (r) => r[receiptField] || '—' },
      { key: headDesc, header: 'Head' },
      { key: narration, header: 'Narration', hideOnPhone: true },
      { key: 'tran_type', header: 'Mode', render: (r) => `${label(r.tran_type)}${r.tran_reference ? ` · ${r.tran_reference}` : ''}` },
      moneyCol('amount', 'Amount'),
    ],
    fields: [
      { name: head, label: 'Account head', type: 'select', lookup: headLookup, required: true },
      { name: dateField, label: 'Date', type: 'date', required: true, defaultValue: today },
      { name: manualField, label: manualField === 'receipt_no' ? 'Receipt no' : 'Voucher no', help: `${sysField === 'voucher_no' ? 'Voucher' : 'Receipt'} no is numbered automatically` },
      { name: 'amount', label: 'Amount', type: 'decimal', required: true, validate: (v) => (Number(v) > 0 ? null : 'Must be more than 0') },
      { name: 'tran_type', label: 'Payment mode', type: 'select', options: TRAN_TYPES, required: true, defaultValue: 'CASH' },
      { name: 'tran_reference', label: 'Reference', help: 'Card / Farwan / cheque reference, or the creditor for credit' },
      { name: narration, label: 'Narration', type: 'textarea' },
      active,
    ],
  }
}
export const expensesConfig = cashBook('expenses', 'Expense', 'expense_id', 'voucher_no', 'receipt_no', 'expense_date', 'expense_head_id', 'expense-heads', 'expense_head_desc', 'expense_narration', '/accounts/expenses')
export const paymentsConfig = cashBook('daily-payments', 'Payment', 'payment_id', 'voucher_no', 'receipt_no', 'payment_date', 'payment_head_id', 'payment-heads', 'payment_head_desc', 'payment_narration', '/accounts/payments')
export const receiptsConfig = cashBook('daily-receipts', 'Receipt', 'rec_id', 'receipt_no', 'voucher_no', 'receipt_date', 'receipt_head_id', 'receipt-heads', 'receipt_head_desc', 'receipt_narration', '/accounts/receipts')

/* ------------------------------------------------------------------ suppliers */
export const suppliersConfig: ResourceConfig = {
  title: 'Suppliers', singular: 'Supplier', endpoint: 'suppliers', idKey: 'supplier_id', screen: '/suppliers', ordering: 'supplier_name',
  columns: [
    { key: 'supplier_name', header: 'Supplier', primary: true, render: (r) => title(r.supplier_name, r.contact_person) },
    { key: 'mobile', header: 'Mobile' }, { key: 'tax_no', header: 'Tax no.', hideOnPhone: true }, activeCol,
  ],
  fields: [
    { name: 'supplier_name', label: 'Supplier name', required: true }, { name: 'contact_person', label: 'Contact person' },
    { name: 'mobile', label: 'Mobile', type: 'tel', validate: MOBILE }, { name: 'email', label: 'Email', type: 'email' },
    { name: 'tax_no', label: 'Tax no.' }, { name: 'address', label: 'Address', type: 'textarea' }, active,
  ],
}
export const supplierPaymentsConfig: ResourceConfig = {
  title: 'Supplier payments', singular: 'Supplier payment', endpoint: 'supplier-payments', idKey: 'payment_id', screen: '/suppliers',
  canEdit: false, canDelete: false,
  columns: [
    { key: 'voucher_no', header: 'Voucher', primary: true, render: (r) => title(r.voucher_no, date(r.payment_date)) },
    { key: 'supplier_name', header: 'Supplier' },
    { key: 'purchase_id', header: 'Purchase', render: (r) => (r.purchase_id ? title(`#${r.purchase_id}`, r.supplier_reference_no ? `Inv ${r.supplier_reference_no}` : undefined) : 'On account') },
    { key: 'tran_type', header: 'Mode', render: (r) => `${label(r.tran_type)}${r.tran_reference ? ` · ${r.tran_reference}` : ''}` },
    moneyCol('amount', 'Amount'),
  ],
  fields: [
    { name: 'supplier_id', label: 'Supplier', type: 'select', lookup: 'suppliers', required: true },
    { name: 'purchase_id', label: 'Against purchase', type: 'select', lookup: 'open-purchases', help: 'Leave empty for an on-account payment' },
    { name: 'payment_date', label: 'Date', type: 'date', required: true, defaultValue: today },
    { name: 'amount', label: 'Amount', type: 'decimal', required: true, validate: (v) => (Number(v) > 0 ? null : 'Must be more than 0') },
    { name: 'tran_type', label: 'Payment mode', type: 'select', options: PAY_MODES, required: true, defaultValue: 'CASH' },
    { name: 'tran_reference', label: 'Reference' },
  ],
  toolbar: (reload) => <PayBillsButton reload={reload} />,
}

/* ------------------------------------------------------------------ inventory */
export const stockConfig: ResourceConfig = {
  title: 'Stock', singular: 'Stock', endpoint: 'stock', idKey: 'stock_id', screen: '/inventory', canCreate: false, canEdit: false, canDelete: false,
  columns: [
    { key: 'material_name', header: 'Material', primary: true, render: (r) => title(r.material_name, `Batch ${r.batch_no ?? '—'}`) },
    { key: 'quantity', header: 'Received', align: 'right', render: (r) => `${qty(r.quantity)} ${r.unit_name ?? ''}` },
    { key: 'distributed', header: 'Issued', align: 'right', render: (r) => qty(r.distributed ?? 0) },
    { key: 'balance', header: 'Balance', align: 'right', render: (r) => <b className={Number(r.balance) <= 5 ? 'due' : ''}>{qty(r.balance ?? 0)}</b> },
  ],
  fields: [],
}
export const purchasesConfig: ResourceConfig = {
  title: 'Purchases', singular: 'Purchase', endpoint: 'purchases', idKey: 'purchase_id', screen: '/inventory', canEdit: false, deleteLabel: 'Cancel purchase',
  searchPlaceholder: 'Supplier, invoice no…', dateRange: { column: 'purchase_date', from: monthStart, to: today },
  columns: [
    { key: 'purchase_id', header: 'Purchase', primary: true, render: (r) => title(`#${r.purchase_id} · ${r.supplier_name ?? ''}`, `${date(r.purchase_date)}${r.supplier_reference_no ? ` · Inv ${r.supplier_reference_no}` : ''}`) },
    moneyCol('total_amount', 'Total'), moneyCol('paid_amount', 'Paid'), moneyCol('balance', 'Balance'),
    { key: 'active', header: 'Status', render: (r) => <Pill value={r.active ? 'ACTIVE' : 'CANCELLED'} tone={r.active ? 'paid' : 'cancelled'} /> },
  ],
  fields: [],
  detail: (r) => [['Supplier', r.supplier_name], ['Date', date(r.purchase_date)], ['Invoice', r.supplier_reference_no],
    ['Lines', <div>{(r.details ?? []).map((d: Row) => <div key={d.purchase_det_id}>{d.material_name}: {qty(d.quantity)} {d.unit_name} × {money(d.rate)} = <b>{money(d.price)}</b></div>)}</div>],
    ['Total', money(r.total_amount)], ['Paid', money(r.paid_amount)], ['Balance', money(r.balance)]],
  createSheet: (close, saved) => <PurchaseSheet onClose={close} onSaved={saved} />,
}
export const distributionsConfig: ResourceConfig = {
  title: 'Distributions', singular: 'Distribution', endpoint: 'distributions', idKey: 'dist_id', screen: '/inventory', canEdit: false, deleteLabel: 'Reverse',
  createLabel: 'Issue material',
  columns: [
    { key: 'material_name', header: 'Material', primary: true, render: (r) => title(r.material_name, date(r.distributed_date)) },
    { key: 'quantity', header: 'Quantity', align: 'right', render: (r) => `${qty(r.quantity)} ${r.unit_name ?? ''}` },
    { key: 'active', header: 'Status', render: (r) => <Pill value={r.active ? 'ISSUED' : 'REVERSED'} tone={r.active ? 'paid' : 'cancelled'} /> },
  ],
  fields: [
    { name: 'material_id', label: 'Material', type: 'select', lookup: 'materials', required: true },
    { name: 'unit_id', label: 'Unit', type: 'select', lookup: 'units' },
    { name: 'quantity', label: 'Quantity', type: 'decimal', required: true, validate: (v) => (Number(v) > 0 ? null : 'Must be more than 0') },
    { name: 'distributed_date', label: 'Date', type: 'date', required: true, defaultValue: today },
    { name: 'active', label: 'Active', type: 'switch', createOnly: true, defaultValue: true },
  ],
}
export const materialsConfig: ResourceConfig = {
  title: 'Materials', singular: 'Material', endpoint: 'materials', idKey: 'material_id', screen: '/inventory',
  columns: [{ key: 'material_name', header: 'Material', primary: true, render: (r) => title(r.material_name, r.local_name) }, activeCol],
  fields: [{ name: 'material_name', label: 'Material name', required: true }, { name: 'local_name', label: 'Local name' }, active],
}
export const stockLedgerConfig: ResourceConfig = {
  title: 'Stock ledger', singular: 'Transaction', endpoint: 'stock-transactions', idKey: 'stock_txn_id', screen: '/inventory',
  canCreate: false, canEdit: false, canDelete: false, searchPlaceholder: false,
  chips: { name: 'txn_type', options: [{ value: 'IN', label: 'In' }, { value: 'OUT', label: 'Out' }] },
  columns: [
    { key: 'material_name', header: 'Material', primary: true, render: (r) => title(r.material_name, date(r.created_at)) },
    { key: 'txn_type', header: 'Type' }, { key: 'quantity', header: 'Qty', align: 'right', render: (r) => qty(r.quantity) },
    { key: 'reference_type', header: 'Reference', render: (r) => `${r.reference_type} #${r.reference_id}` },
  ],
  fields: [],
}

/* ------------------------------------------------------------------ fleet */
export const vehiclesConfig: ResourceConfig = {
  title: 'Vehicles', singular: 'Vehicle', endpoint: 'vehicles', idKey: 'vehicle_id', screen: '/vehicles',
  columns: [
    { key: 'vehicle_name', header: 'Vehicle', primary: true, render: (r) => title(r.vehicle_name, r.vehicle_no) },
    dateCol('reg_renewal', 'Reg. renewal'), dateCol('insur_expiry', 'Insurance expiry'), activeCol,
  ],
  fields: [
    { name: 'vehicle_name', label: 'Vehicle name', required: true }, { name: 'vehicle_no', label: 'Registration no.', required: true, uppercase: true },
    { name: 'model_no', label: 'Model' }, { name: 'reg_renewal', label: 'Registration renewal', type: 'date' },
    { name: 'insur_expiry', label: 'Insurance expiry', type: 'date' }, { name: 'rfid', label: 'RFID' }, { name: 'rfcode', label: 'RF code' }, active,
  ],
}
export const driversConfig: ResourceConfig = {
  title: 'Drivers', singular: 'Driver', endpoint: 'drivers', idKey: 'driver_id', screen: '/drivers',
  columns: [{ key: 'driver_name', header: 'Driver', primary: true, render: (r) => title(r.driver_name, r.driver_mob) }, { key: 'driver_email', header: 'Email', hideOnPhone: true }, activeCol],
  fields: [
    { name: 'driver_name', label: 'Name', required: true }, { name: 'driver_mob', label: 'Mobile', type: 'tel', required: true, validate: MOBILE },
    { name: 'driver_email', label: 'Email', type: 'email' }, { name: 'address', label: 'Address' }, { name: 'details', label: 'Details', type: 'textarea' }, active,
  ],
}

/* ------------------------------------------------------------------ catalog */
/** Arabic local name suggested by the server from the English item name. */
export const suggestLocalName = (name: string) => http.post<Record<string, string>>('/items/local-names/', { names: [name] }).then((r) => r[name] ?? '')

export const itemsConfig: ResourceConfig = {
  title: 'Items', singular: 'Item', endpoint: 'items', idKey: 'item_id', screen: '/catalog', searchPlaceholder: 'Code or name…', ordering: 'show_order',
  columns: [
    { key: 'show_order', header: 'Order', align: 'right' },
    { key: 'item_name', header: 'Item', primary: true, render: (r) => <div className="row"><ItemIcon icon={r.icon} name={r.item_name} size={34} />{title(r.item_name, [r.item_code, r.local_name].filter(Boolean).join(' · '))}</div> },
    moneyCol('cost', 'Cost'), { key: 'tax_percent', header: 'Tax %', align: 'right' },
    { key: 'dynamic_price', header: 'Price', render: (r) => (r.dynamic_price ? <span className="pill pill-warn">Dynamic</span> : <span className="muted small">Fixed</span>) },
    { key: 'dynamic_sized', header: 'Qty', render: (r) => (r.dynamic_sized ? <span className="pill pill-warn">Decimal</span> : <span className="muted small">Whole</span>) }, activeCol,
  ],
  fields: [
    { name: 'item_code', label: 'Item code', uppercase: true, readOnlyOnEdit: true, placeholder: 'Auto', help: 'Leave empty: numbered automatically' }, { name: 'item_name', label: 'Item name', required: true },
    { name: 'local_name', label: 'Local name', placeholder: 'Arabic name', suggest: { from: 'item_name', label: 'Auto', get: suggestLocalName } },
    { name: 'show_order', label: 'Show order', type: 'number', help: 'Items are shown on the sale screen in this order (lowest first). Empty = at the end.',
      validate: (v) => (v === '' || v === null || (Number.isInteger(Number(v)) && Number(v) >= 0) ? null : 'Whole number, 0 or more') },
    { name: 'cost', label: 'Cost', type: 'decimal', required: true, defaultValue: 0 },
    { name: 'tax_percent', label: 'Tax %', type: 'decimal', required: true, defaultValue: 0 },
    { name: 'icon', label: 'Icon / picture', type: 'icon', iconFor: 'item_name' },
    { name: 'dynamic_price', label: 'Dynamic price (rate typed on the sale; price list rate may be 0)', type: 'switch', defaultValue: false },
    { name: 'dynamic_sized', label: 'Dynamic sized (quantity on the sale may have decimals; otherwise whole numbers)', type: 'switch', defaultValue: false },
    active,
  ],
  toolbar: (reload) => <FillLocalNames reload={reload} />,
}

/** Fill the local name of every item that has none. */
function FillLocalNames({ reload }: { reload: () => void }) {
  const { can } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (!can('/catalog', 'edit')) return null
  return (
    <Button variant="secondary" icon={<Wand2 size={18} />} loading={busy} title="Fill the local (Arabic) name of items that have none"
      onClick={async () => {
        setBusy(true)
        try { const r = await http.post<{ updated: Row[] }>('/items/fill-local-names/'); toast.ok(r.updated.length ? `Local name filled for ${r.updated.length} items` : 'Every item already has a local name'); reload() }
        catch (e) { toast.err(e) } finally { setBusy(false) }
      }}>Auto local names</Button>
  )
}
export const servicesConfig: ResourceConfig = {
  title: 'Service types', singular: 'Service type', endpoint: 'service-types', idKey: 'service_type_id', screen: '/catalog', ordering: 'show_order',
  columns: [
    { key: 'show_order', header: 'Order', align: 'right' },
    { key: 'service_type_name', header: 'Service', primary: true, render: (r) => title(r.service_type_name, r.service_local_name) },
    { key: 'extra_percent', header: 'Extra %', align: 'right' }, { key: 'reduction_percent', header: 'Reduction %', align: 'right' }, activeCol,
  ],
  fields: [
    { name: 'service_type_name', label: 'Service name', required: true }, { name: 'service_local_name', label: 'Local name' },
    { name: 'show_order', label: 'Show order', type: 'number', help: 'Services are shown on the sale and price screens in this order (lowest first). Empty = at the end.',
      validate: (v) => (v === '' || v === null || (Number.isInteger(Number(v)) && Number(v) >= 0) ? null : 'Whole number, 0 or more') },
    { name: 'extra_percent', label: 'Extra charge %', type: 'decimal', required: true, defaultValue: 0 },
    { name: 'reduction_percent', label: 'Reduction %', type: 'decimal', required: true, defaultValue: 0 }, active,
  ],
}

/* ------------------------------------------------------------------ new purchase (lines) */
interface PLine { material_id: string; unit_id: string; quantity: string; rate: string }
const blankLine = (): PLine => ({ material_id: '', unit_id: '', quantity: '', rate: '' })

function PurchaseSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const suppliers = useLookup('suppliers')
  const materials = useLookup('materials')
  const units = useLookup('units')
  const [supplier, setSupplier] = useState('')
  const [on, setOn] = useState(today())
  const [inv, setInv] = useState('')
  const [lines, setLines] = useState<PLine[]>([blankLine(), blankLine(), blankLine()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const setLine = (i: number, patch: Partial<PLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const used = lines.filter((l) => l.material_id)
  const total = used.reduce((t, l) => t + (Number(l.quantity) || 0) * (Number(l.rate) || 0), 0)
  const save = async () => {
    if (!supplier) return setError('Choose the supplier.')
    if (!used.length) return setError('Add at least one material line.')
    if (used.some((l) => !l.unit_id || !(Number(l.quantity) > 0) || l.rate === '' || Number(l.rate) < 0)) return setError('Each line needs a unit, a quantity above 0 and a rate.')
    setBusy(true); setError('')
    try {
      await http.post('/purchases/', { supplier_id: Number(supplier), purchase_date: on, supplier_reference_no: inv.trim() || null,
        details: used.map((l) => ({ material_id: Number(l.material_id), unit_id: Number(l.unit_id), quantity: l.quantity, rate: l.rate })) })
      clearLookups('open-purchases'); toast.ok(`Purchase saved · ${money(total)}`); onSaved()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Sheet wide title="New purchase" onClose={onClose}
      footer={<><span className="grow"><b>Total {money(total)}</b></span><Button size="lg" loading={busy} onClick={save}>Save purchase</Button></>}>
      <div className="form form-grid">
        <Field label="Supplier *"><select className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)}><option value="">Choose…</option>{suppliers.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        <Field label="Date *"><input type="date" className="input" value={on} onChange={(e) => setOn(e.target.value)} /></Field>
        <div className="full"><Field label="Supplier invoice no."><input className="input" value={inv} onChange={(e) => setInv(e.target.value)} /></Field></div>
      </div>
      <div className="plines">
        {lines.map((l, i) => (
          <div key={i} className="pline">
            <select className="input input-sm" value={l.material_id} onChange={(e) => setLine(i, { material_id: e.target.value })} aria-label="Material"><option value="">Material</option>{materials.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            <select className="input input-sm" value={l.unit_id} onChange={(e) => setLine(i, { unit_id: e.target.value })} aria-label="Unit"><option value="">Unit</option>{units.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            <input className="input input-sm" inputMode="decimal" placeholder="Qty" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} aria-label="Quantity" />
            <input className="input input-sm" inputMode="decimal" placeholder="Rate" value={l.rate} onChange={(e) => setLine(i, { rate: e.target.value })} aria-label="Rate" />
            <button className="icon-btn" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove line"><Trash2 size={16} /></button>
          </div>
        ))}
        <Button variant="secondary" size="sm" icon={<Plus size={16} />} onClick={() => setLines((ls) => [...ls, blankLine()])}>Add line</Button>
      </div>
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  )
}

