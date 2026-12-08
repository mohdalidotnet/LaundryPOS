import { Crosshair, ExternalLink, Loader2, MessageCircle, Printer, Search, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { errorText, http, lookup, pdfUrl, type Option } from './api'
import { mapsUrl } from './format'
import type { Row } from './types'

/* ------------------------------------------------------------------ button */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'success' | 'danger'; size?: 'md' | 'lg' | 'sm'; icon?: ReactNode; loading?: boolean; block?: boolean
}
export function Button({ variant = 'primary', size = 'md', icon, loading, block, children, className = '', disabled, ...rest }: BtnProps) {
  return (
    <button className={`btn btn-${variant} btn-${size} ${block ? 'btn-block' : ''} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="spin" size={18} /> : icon}{children && <span>{children}</span>}
    </button>
  )
}

export const Spinner = ({ label }: { label?: string }) => (
  <div className="center-pad"><Loader2 className="spin" size={28} />{label && <span className="muted">{label}</span>}</div>
)

export const Empty = ({ icon, title, text }: { icon?: ReactNode; title: string; text?: string }) => (
  <div className="empty">{icon}<b>{title}</b>{text && <span className="muted">{text}</span>}</div>
)

export const Pill = ({ value, tone }: { value: string; tone?: string }) => (
  <span className={`pill pill-${tone ?? value.toLowerCase()}`}>{value.replace(/_/g, ' ').toLowerCase()}</span>
)

/* ------------------------------------------------------------------ sheet: bottom sheet on phones, centred dialog on tablets */
let openSheets = 0
export function Sheet({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Escape closes only the top sheet when sheets are stacked (e.g. customer search over checkout)
    const esc = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('.sheet-backdrop')
      if (e.key === 'Escape' && all[all.length - 1] === ref.current) onClose()
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  useEffect(() => {
    openSheets += 1
    document.body.classList.add('no-scroll')
    return () => { openSheets -= 1; if (!openSheets) document.body.classList.remove('no-scroll') }
  }, [])
  return (
    <div className="sheet-backdrop" ref={ref} onClick={onClose}>
      <div className={`sheet ${wide ? 'sheet-wide' : ''}`} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ toast */
type Toast = { id: number; kind: 'ok' | 'err'; text: string }
const ToastCtx = createContext<{ ok: (t: string) => void; err: (e: unknown) => void } | null>(null)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setList((l) => [...l, { id, kind, text }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === 'err' ? 5000 : 2500)
  }, [])
  const api = useRef({ ok: (t: string) => push('ok', t), err: (e: unknown) => push('err', typeof e === 'string' ? e : errorText(e)) })
  return (
    <ToastCtx.Provider value={api.current}>
      {children}
      <div className="toasts" aria-live="polite">{list.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}>{t.text}</div>)}</div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)!

/* ------------------------------------------------------------------ 80 mm receipt: loads the PDF and prints it from a hidden frame */
export function PrintButton({ url, children = 'Print receipt', size, variant = 'secondary', block }: { url: string; children?: ReactNode; size?: BtnProps['size']; variant?: BtnProps['variant']; block?: boolean }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const print = async () => {
    setBusy(true)
    try {
      const src = await pdfUrl(url)
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
      frame.src = src
      document.body.appendChild(frame)
      frame.onload = () => {
        try { frame.contentWindow?.focus(); frame.contentWindow?.print() } catch { window.open(src, '_blank') }
        setTimeout(() => { frame.remove(); URL.revokeObjectURL(src) }, 60_000)
      }
      // phones cannot print from a frame: open the PDF so the system share/print sheet can be used
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) window.open(src, '_blank')
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  return <Button variant={variant} size={size} block={block} icon={<Printer size={18} />} loading={busy} onClick={print}>{children}</Button>
}

/* ------------------------------------------------------------------ send on WhatsApp: the receipt as a message to the customer */
/** `url` is /orders/{id}/whatsapp/ or /collections/{id}/whatsapp/. The server writes the receipt as text; WhatsApp
 *  opens on the customer's WhatsApp number (or mobile) with the text filled in, and the user presses Send. */
export function WhatsAppButton({ url, children = 'Send on WhatsApp', size, variant = 'secondary', block }: { url: string; children?: ReactNode; size?: BtnProps['size']; variant?: BtnProps['variant']; block?: boolean }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const send = async () => {
    // open the tab inside the tap so it is not blocked as a pop-up
    const tab = window.open('', '_blank')
    setBusy(true)
    try {
      const r = await http.get<{ url: string | null; customer_name: string }>(url)
      if (!r.url) { tab?.close(); toast.err(`${r.customer_name} has no WhatsApp or mobile number. Add it on the customer first.`); return }
      if (tab) tab.location.href = r.url
      else window.location.href = r.url
    } catch (e) { tab?.close(); toast.err(e) } finally { setBusy(false) }
  }
  return <Button variant={variant} size={size} block={block} icon={<MessageCircle size={18} />} loading={busy} onClick={send}>{children}</Button>
}

/* ------------------------------------------------------------------ inputs */
export function Field({ label, children, error, hint }: { label: string; children: ReactNode; error?: string; hint?: string }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && !error && <span className="muted small">{hint}</span>}{error && <span className="field-error">{error}</span>}</label>
}

/** Big touch chips, e.g. payment modes. */
export function Chips<T extends string>({ value, options, onChange, render }: { value: T; options: T[]; onChange: (v: T) => void; render?: (v: T) => ReactNode }) {
  return <div className="chips">{options.map((o) => <button type="button" key={o} className={`chip ${o === value ? 'on' : ''}`} onClick={() => onChange(o)}>{render ? render(o) : o}</button>)}</div>
}

/** Search box with a clear button. */
export function SearchBox({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean }) {
  return (
    <div className="search"><Search size={18} /><input placeholder={placeholder} value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" className="icon-btn" onClick={() => onChange('')} aria-label="Clear"><X size={16} /></button>}</div>
  )
}

/** Pick list from /lookups/<name>/ (cached). Pass no name to load nothing. */
export function useLookup(name?: string, params: Row = {}) {
  const [options, setOptions] = useState<Option[]>([])
  const key = JSON.stringify(params)
  useEffect(() => {
    if (!name) { setOptions([]); return }
    let live = true
    lookup(name, JSON.parse(key)).then((o) => { if (live) setOptions(o) }).catch(() => { if (live) setOptions([]) })
    return () => { live = false }
  }, [name, key])
  return options
}

/** true on tablets / POS terminals (the side-by-side layout). */
export function useWide() {
  const q = '(min-width: 760px)'
  const [wide, setWide] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

/** Tabs across the top of a screen (Inventory, Accounts, Fleet…). */
export function Tabs<K extends string>({ value, tabs, onChange }: { value: K; tabs: { key: K; label: string }[]; onChange: (k: K) => void }) {
  return <div className="seg scroll-x" role="tablist">{tabs.map((t) => <button key={t.key} role="tab" aria-selected={t.key === value} className={`seg-btn ${t.key === value ? 'on' : ''}`} onClick={() => onChange(t.key)}>{t.label}</button>)}</div>
}

/** "lat, lng" from a Google Maps link (…/@25.28,51.52,… or ?q=25.28,51.52) or a typed pair. */
export function parseLatLng(text: string): [string, string] | null {
  const m = /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(text)
    ?? /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i.exec(text)
    ?? /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text)
  if (!m) return null
  const lat = Number(m[1]), lng = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat.toFixed(7), lng.toFixed(7)] : null
}

/** Map pin of an address: device GPS, a pasted Google Maps link, or typed numbers. */
export function LocationField({ lat, lng, onChange }: { lat: string; lng: string; onChange: (lat: string, lng: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const locate = () => {
    if (!navigator.geolocation) return setMsg('This device cannot share its location. Paste a Google Maps link instead.')
    if (!window.isSecureContext) return setMsg('Location needs https (or localhost). Paste a Google Maps link instead.')
    setBusy(true); setMsg('')
    navigator.geolocation.getCurrentPosition(
      (p) => { onChange(p.coords.latitude.toFixed(7), p.coords.longitude.toFixed(7)); setBusy(false) },
      (e) => { setMsg(e.code === 1 ? 'Location permission was refused.' : 'Could not get the location. Try again outdoors or paste a link.'); setBusy(false) },
      { enableHighAccuracy: true, timeout: 15000 })
  }
  const paste = (text: string) => {
    const got = parseLatLng(text)
    if (got) { onChange(got[0], got[1]); setMsg('') } else if (text.trim()) setMsg('No coordinates found in that text. Share the pin from Google Maps and paste the link with @lat,lng.')
  }
  return (
    <div className="field">
      <span className="field-label">Location</span>
      <div className="loc-row">
        <input className="input" inputMode="decimal" placeholder="Latitude" value={lat} onChange={(e) => onChange(e.target.value, lng)} aria-label="Latitude" />
        <input className="input" inputMode="decimal" placeholder="Longitude" value={lng} onChange={(e) => onChange(lat, e.target.value)} aria-label="Longitude" />
      </div>
      <div className="loc-row">
        <Button type="button" variant="secondary" size="sm" icon={<Crosshair size={16} />} loading={busy} onClick={locate}>Use my location</Button>
        <input className="input input-sm" placeholder="or paste a Google Maps link" onPaste={(e) => { e.preventDefault(); paste(e.clipboardData.getData('text')) }}
          onBlur={(e) => { paste(e.target.value); e.target.value = '' }} />
        {lat && lng && <a className="btn btn-ghost btn-sm" href={mapsUrl('', lat, lng)} target="_blank" rel="noreferrer"><ExternalLink size={16} /><span>Map</span></a>}
      </div>
      {msg && <span className="field-error">{msg}</span>}
    </div>
  )
}
