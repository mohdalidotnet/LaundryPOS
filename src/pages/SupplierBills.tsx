/* Pay several bills (purchases) of one supplier in one payment voucher. */
import { HandCoins } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { errorText, http, lookup, type Option } from '../api'
import { useAuth } from '../auth'
import { date, label, money, PAY_MODES, r2, today } from '../format'
import { Button, Chips, Field, Sheet, Spinner, useToast } from '../ui'

interface Bill { purchase_id: number; purchase_date: string; supplier_reference_no: string | null; total_amount: number; paid_amount: number; balance: number }

export function PayBillsButton({ reload }: { reload: () => void }) {
  const { can } = useAuth()
  const [open, setOpen] = useState(false)
  if (!can('/suppliers', 'add')) return null
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><HandCoins size={18} /> Pay bills</Button>
      {open && <PayBillsSheet onClose={() => setOpen(false)} onDone={() => { setOpen(false); reload() }} />}
    </>
  )
}

function PayBillsSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [suppliers, setSuppliers] = useState<Option[]>([])
  const [supplierId, setSupplierId] = useState('')
  const [bills, setBills] = useState<Bill[] | null>(null)
  const [pay, setPay] = useState<Record<number, string>>({})
  const [toPay, setToPay] = useState('')
  const [mode, setMode] = useState('CASH')
  const [ref, setRef] = useState('')
  const [on, setOn] = useState(today())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { lookup('suppliers').then(setSuppliers).catch(() => setSuppliers([])) }, [])
  useEffect(() => {
    setBills(null); setPay({}); setToPay(''); setError('')
    if (!supplierId) return
    http.get<Bill[]>('/supplier-payments/open-bills/', { supplier_id: supplierId })
      .then(setBills).catch((e) => { setError(errorText(e)); setBills([]) })
  }, [supplierId])

  const total = useMemo(() => r2(Object.values(pay).reduce((t, v) => t + (Number(v) || 0), 0)), [pay])
  const due = r2((bills ?? []).reduce((t, b) => t + Number(b.balance), 0))
  const toggle = (b: Bill) => setPay((p) => { const n = { ...p }; if (b.purchase_id in n) delete n[b.purchase_id]; else n[b.purchase_id] = String(b.balance); return n })
  const spread = (v: string) => {
    setToPay(v)
    let left = Number(v) || 0
    const n: Record<number, string> = {}
    for (const b of bills ?? []) {
      if (left <= 0) break
      const a = r2(Math.min(left, Number(b.balance)))
      n[b.purchase_id] = String(a); left = r2(left - a)
    }
    setPay(n)
  }
  const submit = async () => {
    const rows = Object.entries(pay).map(([id, v]) => ({ purchase_id: Number(id), amount: Number(v) || 0 })).filter((r) => r.amount > 0)
    if (!rows.length) return setError('Tick the bills to pay.')
    const over = rows.find((r) => r.amount > Number(bills?.find((b) => b.purchase_id === r.purchase_id)?.balance ?? 0))
    if (over) return setError(`Purchase #${over.purchase_id}: amount is more than its balance.`)
    setBusy(true); setError('')
    try {
      const r = await http.post<{ voucher_no: string; total: number }>('/supplier-payments/pay-bills/', {
        supplier_id: Number(supplierId), bills: rows, tran_type: mode, tran_reference: ref.trim() || null, payment_date: on })
      toast.ok(`${r.voucher_no}: paid ${money(r.total)} for ${rows.length} bill${rows.length === 1 ? '' : 's'}`)
      onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <Sheet wide title="Pay supplier bills" onClose={onClose}
      footer={<Button size="lg" block variant="success" loading={busy} disabled={!total} onClick={submit}>Pay {money(total)}</Button>}>
      <div className="form">
        <Field label="Supplier *"><select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          <option value="">Select supplier</option>{suppliers.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        {supplierId && (bills === null ? <Spinner /> : !bills.length ? <span className="muted">This supplier has no unpaid bills.</span> : (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th /><th>Date</th><th>Purchase #</th><th>Supplier inv #</th><th className="num">Balance</th><th className="num">Pay now</th></tr></thead>
              <tbody>{bills.map((b) => (
                <tr key={b.purchase_id}>
                  <td onClick={() => toggle(b)}><input type="checkbox" checked={b.purchase_id in pay} readOnly aria-label={`Pay purchase ${b.purchase_id}`} /></td>
                  <td onClick={() => toggle(b)}>{date(b.purchase_date)}</td><td onClick={() => toggle(b)}>#{b.purchase_id}</td><td onClick={() => toggle(b)}>{b.supplier_reference_no ?? '—'}</td>
                  <td className="num" onClick={() => toggle(b)}><b>{money(b.balance)}</b><div className="muted small">of {money(b.total_amount)}</div></td>
                  <td className="num"><input className="input" style={{ width: 100, textAlign: 'right' }} inputMode="decimal" value={pay[b.purchase_id] ?? ''} placeholder="0.00"
                    aria-label={`Amount for purchase ${b.purchase_id}`} onChange={(e) => setPay((p) => ({ ...p, [b.purchase_id]: e.target.value }))} /></td>
                </tr>
              ))}</tbody>
              <tfoot><tr><td /><td colSpan={3}><b>Total</b></td><td className="num"><b>{money(due)}</b></td><td className="num"><b>{money(total)}</b></td></tr></tfoot>
            </table></div>
            <div className="two">
              <Field label="Amount to pay (oldest first)"><input className="input" inputMode="decimal" value={toPay} placeholder="or tick bills" onChange={(e) => spread(e.target.value)} /></Field>
              <Field label="Date *"><input type="date" className="input" value={on} onChange={(e) => setOn(e.target.value)} /></Field>
            </div>
            <Field label="Payment mode"><Chips value={mode} options={PAY_MODES} onChange={setMode} render={label} /></Field>
            {mode !== 'CASH' && <Field label="Reference"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Cheque / Farwan ref" /></Field>}
          </>
        ))}
        {error && <div className="form-error">{error}</div>}
      </div>
    </Sheet>
  )
}
