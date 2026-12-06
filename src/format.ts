export const money = (v: number | string | null | undefined) =>
  Number(v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const qty = (v: number | string) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 })

const ACRONYMS = new Set(['UPI', 'ATM', 'POS'])
export const label = (code?: string | null) =>
  (code ?? '').replace(/_/g, ' ').split(' ').filter(Boolean).map((w) => (ACRONYMS.has(w) ? w : w[0] + w.slice(1).toLowerCase())).join(' ')

export const today = () => new Date().toLocaleDateString('en-CA')
export const nowTime = () => new Date().toTimeString().slice(0, 5)
export const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }

export const date = (iso?: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}
export const time = (t?: string | null) => (t ? t.slice(0, 5) : '')
export const r2 = (n: number) => Math.round(n * 100) / 100

/** Local time with the device's UTC offset, e.g. 2026-12-06T15:40:00+03:00 (what the delivery API expects). */
export function localIso(d = new Date()) {
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  return `${d.toLocaleDateString('en-CA')}T${d.toTimeString().slice(0, 8)}${sign}${pad(off / 60)}:${pad(off % 60)}`
}

export const TRAN_TYPES = ['CASH', 'CARD', 'UPI', 'BANK', 'CHEQUE']

/** Google Maps link: the exact pin when known, else a search for the address. */
export const mapsUrl = (address: string, lat?: string | number | null, lng?: string | number | null) =>
  lat != null && lng != null && lat !== '' && lng !== ''
    ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
