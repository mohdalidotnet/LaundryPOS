/* Customer search and quick add (name, mobile, address and map location), used by New sale, bookings and forms. */
import { Search, UserPlus, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { errorText, http, lookup, type Option } from './api'
import { useAuth } from './auth'
import type { Customer } from './types'
import { CUSTOMER_NATURES, label } from './format'
import { Button, Field, LocationField, Sheet, Spinner, useToast } from './ui'

export interface Picked { value: number; label: string }

/** A customer chip that opens the picker. `full` is the customer record (for filling addresses). */
export function CustomerField({ value, onChange, disabled }: { value: Picked | null; onChange: (c: Picked | null, full?: Customer) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const pick = async (c: Picked, full?: Customer) => {
    setOpen(false)
    if (full) return onChange(c, full)
    try { onChange(c, await http.get<Customer>(`/customers/${c.value}/`)) } catch { onChange(c) }
  }
  return (
    <>
      {value ? (
        <button type="button" className="customer-chip" disabled={disabled} onClick={() => setOpen(true)}>
          <UserRound size={18} /><b>{value.label}</b>{!disabled && <span className="muted small">Change</span>}
        </button>
      ) : <Button type="button" variant="secondary" block icon={<UserRound size={18} />} onClick={() => setOpen(true)} disabled={disabled}>Choose customer</Button>}
      {open && <CustomerPicker onClose={() => setOpen(false)} onPick={pick} />}
    </>
  )
}

const blank = { customer_name: '', mobile: '', customer_nature: 'NORMAL', zone: '', whatsapp_no: '', building_no: '', street: '', landmark: '', pobox: '', address: '', latitude: '', longitude: '' }

export function CustomerPicker({ onClose, onPick }: { onClose: () => void; onPick: (c: Picked, full?: Customer) => void }) {
  const { can } = useAuth()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Option[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(blank)
  const [sameWa, setSameWa] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof blank>) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => {
    const t = setTimeout(() => { lookup('customers', { q: q.trim() || undefined, limit: 30 }).then(setResults).catch(() => setResults([])) }, 250)
    return () => clearTimeout(t)
  }, [q])

  const startAdd = () => {
    const typed = q.trim()
    setForm({ ...blank, ...(/^[+\d\s-]+$/.test(typed) ? { mobile: typed.replace(/\s/g, '') } : { customer_name: typed }) })
    setError(''); setAdding(true)
  }
  const create = async () => {
    if (form.customer_name.trim().length < 2) return setError('Enter the customer name.')
    if (!/^\+?[0-9 ]{7,18}$/.test(form.mobile.trim())) return setError('Enter a valid mobile number (7-15 digits).')
    if ((form.latitude && !form.longitude) || (!form.latitude && form.longitude)) return setError('Enter both latitude and longitude, or neither.')
    setSaving(true); setError('')
    const v = (s: string) => s.trim() || null
    try {
      const c = await http.post<Customer>('/customers/', {
        customer_name: form.customer_name.trim(), mobile: form.mobile.trim(), customer_nature: form.customer_nature, whatsapp_no: sameWa ? form.mobile.trim() : v(form.whatsapp_no),
        building_no: v(form.building_no), street: v(form.street), zone: v(form.zone), landmark: v(form.landmark), pobox: v(form.pobox), address: v(form.address),
        latitude: v(form.latitude), longitude: v(form.longitude), active: true,
      })
      toast.ok('Customer added')
      onPick({ value: c.customer_id, label: `${c.customer_name} · ${c.mobile ?? ''}` }, c)
    } catch (e) { setError(errorText(e)) } finally { setSaving(false) }
  }

  return (
    <Sheet wide={adding} title={adding ? 'New customer' : 'Customer'} onClose={onClose}
      footer={adding ? <><Button variant="secondary" size="lg" onClick={() => setAdding(false)}>Back</Button><Button size="lg" block loading={saving} onClick={create}>Add customer</Button></> : undefined}>
      {adding ? (
        <div className="form form-grid">
          <Field label="Name *"><input className="input" autoFocus value={form.customer_name} onChange={(e) => set({ customer_name: e.target.value })} /></Field>
          <Field label="Mobile *"><input className="input" inputMode="tel" value={form.mobile} onChange={(e) => set({ mobile: e.target.value })} /></Field>
          <Field label="Customer nature *"><select className="input" value={form.customer_nature} onChange={(e) => set({ customer_nature: e.target.value })}>
            {CUSTOMER_NATURES.map((n) => <option key={n} value={n}>{label(n)}</option>)}</select></Field>
          <span />
          <label className="switch-row"><input type="checkbox" checked={sameWa} onChange={(e) => setSameWa(e.target.checked)} /><span>WhatsApp is the same number</span></label>
          {!sameWa ? <Field label="WhatsApp"><input className="input" inputMode="tel" value={form.whatsapp_no} onChange={(e) => set({ whatsapp_no: e.target.value })} /></Field> : <span />}
          <Field label="Building no."><input className="input" value={form.building_no} onChange={(e) => set({ building_no: e.target.value })} /></Field>
          <Field label="Street"><input className="input" value={form.street} onChange={(e) => set({ street: e.target.value })} /></Field>
          <Field label="Zone"><input className="input" value={form.zone} onChange={(e) => set({ zone: e.target.value })} /></Field>
          <Field label="Landmark"><input className="input" value={form.landmark} onChange={(e) => set({ landmark: e.target.value })} /></Field>
          <Field label="P.O. Box"><input className="input" value={form.pobox} onChange={(e) => set({ pobox: e.target.value })} /></Field>
          <div className="full"><Field label="Address"><textarea className="input" rows={2} value={form.address} onChange={(e) => set({ address: e.target.value })} /></Field></div>
          <div className="full"><LocationField lat={form.latitude} lng={form.longitude} onChange={(latitude, longitude) => set({ latitude, longitude })} /></div>
          {error && <div className="form-error full" role="alert">{error}</div>}
        </div>
      ) : (
        <>
          <div className="search"><Search size={18} /><input autoFocus placeholder="Name or mobile" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear"><X size={16} /></button>}</div>
          <div className="pick-list">
            {results === null ? <Spinner /> : results.map((r) => <button key={r.value} onClick={() => onPick({ value: Number(r.value), label: r.label })}><UserRound size={18} />{r.label}{r.customer_nature === 'HOUSE_DRIVER' && <span className="pill pill-assigned" style={{ marginLeft: 'auto' }}>House driver</span>}</button>)}
            {results?.length === 0 && <span className="muted center-pad">No customer found.</span>}
          </div>
          {can('/customers', 'add') && <Button variant="secondary" block icon={<UserPlus size={18} />} onClick={startAdd}>{q.trim() ? `Add “${q.trim()}”` : 'New customer'}</Button>}
        </>
      )}
    </Sheet>
  )
}
