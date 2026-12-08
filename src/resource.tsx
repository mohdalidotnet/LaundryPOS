/* Generic list + form screen, driven by a config (same idea as the main app's CrudPage, sized for touch).
   Phones: cards. Tablets / POS terminals: a table. Rights come from the screen (View / Add / Edit / Delete). */
import { Pencil, Plus, RefreshCw, Trash2, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { clearLookups, errorText, http, type Option } from './api'
import { useAuth } from './auth'
import { CustomerField } from './customer'
import { IconInput } from './icons'
import { date, label as nice, money, today } from './format'
import type { ApiError, Page, Row } from './types'
import { Button, Empty, Field, LocationField, Pill, SearchBox, Sheet, Spinner, useLookup, useToast, useWide } from './ui'

export interface Col { key: string; header: string; render?: (r: Row) => ReactNode; align?: 'right'; primary?: boolean; hideOnPhone?: boolean }
export interface FieldDef {
  name: string; label: string
  type?: 'text' | 'tel' | 'email' | 'textarea' | 'date' | 'time' | 'decimal' | 'number' | 'select' | 'switch' | 'customer' | 'location' | 'icon'
  lookup?: string; options?: string[]; required?: boolean; defaultValue?: unknown | (() => unknown); help?: string
  createOnly?: boolean; readOnlyOnEdit?: boolean; uppercase?: boolean; min?: number; placeholder?: string
  /** customer field: copy these customer columns into the form when a customer is picked ({form field: customer column}) */
  fillFromCustomer?: Record<string, string>
  validate?: (v: unknown, all: Row) => string | null
  /** a button beside the input that fills it from another field (e.g. local name from the item name) */
  suggest?: { from: string; label: string; get: (source: string) => Promise<string> }
  /** icon field: the field holding the name the default icon is guessed from */
  iconFor?: string
}
export interface ResourceConfig {
  title: string; singular: string; endpoint: string; idKey: string; screen: string
  columns: Col[]; fields: FieldDef[]
  searchPlaceholder?: string | false
  chips?: { name: string; options: { value: string; label: string }[]; allLabel?: string; initial?: string }
  dateRange?: { column: string; from: () => string; to: () => string }
  ordering?: string; params?: Row
  canCreate?: boolean; canEdit?: boolean; canDelete?: boolean; deleteLabel?: string; createLabel?: string
  toPayload?: (v: Row, mode: 'create' | 'edit') => Row
  rowActions?: (row: Row, reload: () => void, close: () => void) => ReactNode
  detail?: (r: Row) => [string, ReactNode][]
  /** custom create screen instead of the form (e.g. a purchase with lines) */
  createSheet?: (close: () => void, saved: () => void) => ReactNode
  /** extra buttons in the list's top bar */
  toolbar?: (reload: () => void) => ReactNode
}

/* ------------------------------------------------------------------ shared cell renderers */
export const title = (main: ReactNode, sub?: ReactNode) => <div className="cell"><b>{main}</b>{sub ? <span className="muted small">{sub}</span> : null}</div>
export const activeCol: Col = { key: 'active', header: 'Status', render: (r) => <Pill value={r.active ? 'ACTIVE' : 'INACTIVE'} tone={r.active ? 'paid' : 'cancelled'} /> }
export const moneyCol = (key: string, header: string): Col => ({ key, header, align: 'right', render: (r) => <b className="mono">{money(r[key])}</b> })
export const dateCol = (key: string, header: string): Col => ({ key, header, render: (r) => date(r[key]) })
export const active: FieldDef = { name: 'active', label: 'Active', type: 'switch', defaultValue: true }

const PAGE = 40
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v))
const cell = (c: Col, r: Row) => (c.render ? c.render(r) : show(r[c.key]))

export function ResourceScreen({ config, embedded }: { config: ResourceConfig; embedded?: boolean }) {
  const { can } = useAuth()
  const toast = useToast()
  const wide = useWide()
  const [q, setQ] = useState('')
  const [chip, setChip] = useState(config.chips?.initial ?? '')
  const [from, setFrom] = useState(() => config.dateRange?.from() ?? '')
  const [to, setTo] = useState(() => config.dateRange?.to() ?? '')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<{ mode: 'create' | 'edit'; row?: Row } | null>(null)
  const [creating, setCreating] = useState(false)

  const allowAdd = config.canCreate !== false && can(config.screen, 'add')
  const allowEdit = config.canEdit !== false && config.fields.length > 0 && can(config.screen, 'edit')
  const allowDelete = config.canDelete !== false && can(config.screen, 'delete')

  const params = useMemo(() => {
    const p: Row = { page_size: PAGE, ordering: config.ordering ?? `-${config.idKey}`, ...config.params }
    if (q.trim()) p.search = q.trim()
    if (config.chips && chip) p[config.chips.name] = chip
    if (config.dateRange) { if (from) p[`${config.dateRange.column}_from`] = from; if (to) p[`${config.dateRange.column}_to`] = to }
    return p
  }, [config, q, chip, from, to])

  const load = useCallback((pg = 1) => {
    setError('')
    if (pg === 1) setRows(null)
    http.get<Page<Row> | Row[]>(`/${config.endpoint}/`, { ...params, page: pg })
      .then((d) => {
        const list = Array.isArray(d) ? d : d.results
        setCount(Array.isArray(d) ? d.length : d.count)
        setRows((old) => (pg === 1 ? list : [...(old ?? []), ...list]))
        setPage(pg)
      })
      .catch((e) => { setError(errorText(e)); setRows((old) => old ?? []) })
  }, [config.endpoint, params])
  useEffect(() => { const t = setTimeout(() => load(1), 250); return () => clearTimeout(t) }, [load])

  const reload = () => load(1)
  const primary = config.columns.find((c) => c.primary) ?? config.columns[0]
  const rest = config.columns.filter((c) => c !== primary)

  return (
    <div className={embedded ? 'stack' : 'page'}>
      {!embedded && <div className="page-head"><h1>{config.title}</h1>{rows && <span className="muted small">{count} found</span>}</div>}
      <div className="page-top">
        {config.searchPlaceholder !== false && <SearchBox value={q} onChange={setQ} placeholder={config.searchPlaceholder ?? 'Search'} />}
        {config.searchPlaceholder === false && <span className="grow" />}
        {config.toolbar?.(reload)}
        <button className="icon-btn" onClick={reload} aria-label="Refresh"><RefreshCw size={18} /></button>
        {allowAdd && <Button icon={<Plus size={18} />} onClick={() => (config.createSheet ? setCreating(true) : setForm({ mode: 'create' }))}>{wide ? config.createLabel ?? `New ${config.singular.toLowerCase()}` : 'New'}</Button>}
      </div>
      {(config.chips || config.dateRange) && (
        <div className="filters">
          {config.chips && (
            <div className="chips scroll-x">
              <button className={`chip chip-sm ${!chip ? 'on' : ''}`} onClick={() => setChip('')}>{config.chips.allLabel ?? 'All'}</button>
              {config.chips.options.map((o) => <button key={o.value} className={`chip chip-sm ${chip === o.value ? 'on' : ''}`} onClick={() => setChip(o.value)}>{o.label}</button>)}
            </div>
          )}
          {config.dateRange && (
            <div className="date-range">
              <input type="date" className="input input-sm" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
              <span className="muted">to</span>
              <input type="date" className="input input-sm" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            </div>
          )}
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
      {rows === null ? <Spinner /> : !rows.length ? <Empty title={`No ${config.title.toLowerCase()}`} text={q || chip ? 'Try another search or filter.' : undefined} /> : wide ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{config.columns.map((c) => <th key={c.key} className={c.align === 'right' ? 'num' : ''}>{c.header}</th>)}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r[config.idKey]} onClick={() => setOpen(r)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(r) }}>
                {config.columns.map((c) => <td key={c.key} className={c.align === 'right' ? 'num' : ''}>{cell(c, r)}</td>)}
              </tr>))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cards">
          {rows.map((r) => (
            <button key={r[config.idKey]} className="card list-card" onClick={() => setOpen(r)}>
              <div className="list-card-main">{cell(primary, r)}</div>
              <dl className="mini-kv">{rest.filter((c) => !c.hideOnPhone).map((c) => <div key={c.key}><dt>{c.header}</dt><dd className={c.align === 'right' ? 'num' : ''}>{cell(c, r)}</dd></div>)}</dl>
            </button>
          ))}
        </div>
      )}
      {rows && rows.length < count && <Button variant="secondary" block onClick={() => load(page + 1)}>Load more ({count - rows.length} left)</Button>}

      {open && !form && (
        <RowSheet config={config} row={open} onClose={() => setOpen(null)} reload={reload}
          onEdit={allowEdit ? () => setForm({ mode: 'edit', row: open }) : undefined}
          onDelete={allowDelete ? async () => {
            try { await http.del(`/${config.endpoint}/${open[config.idKey]}/`); toast.ok(`${config.singular} ${config.deleteLabel ? 'updated' : 'deleted'}`); setOpen(null); reload() }
            catch (e) { toast.err(e) }
          } : undefined} />
      )}
      {form && (
        <FormSheet config={config} mode={form.mode} row={form.row} onClose={() => setForm(null)}
          onSaved={(saved) => { setForm(null); setOpen(form.mode === 'edit' ? saved : null); reload() }} />
      )}
      {creating && config.createSheet?.(() => setCreating(false), () => { setCreating(false); reload() })}
    </div>
  )
}

/* ------------------------------------------------------------------ one row: details + actions */
function RowSheet({ config, row, onClose, reload, onEdit, onDelete }: { config: ResourceConfig; row: Row; onClose: () => void; reload: () => void; onEdit?: () => void; onDelete?: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const pairs: [string, ReactNode][] = config.detail ? config.detail(row) : config.columns.map((c) => [c.header, cell(c, row)])
  const extra = config.rowActions?.(row, () => { onClose(); reload() }, onClose)
  const primary = config.columns.find((c) => c.primary) ?? config.columns[0]
  return (
    <Sheet title={config.singular} onClose={onClose}
      footer={(onEdit || onDelete || extra) ? (
        <div className="action-grid">
          {extra}
          {onEdit && <Button size="lg" variant="secondary" icon={<Pencil size={18} />} onClick={onEdit}>Edit</Button>}
          {onDelete && !confirm && <Button size="lg" variant="danger" icon={<Trash2 size={18} />} onClick={() => setConfirm(true)}>{config.deleteLabel ?? 'Delete'}</Button>}
          {onDelete && confirm && <Button size="lg" variant="danger" loading={busy} onClick={async () => { setBusy(true); await onDelete(); setBusy(false) }}>Tap again to {(config.deleteLabel ?? 'delete').toLowerCase()}</Button>}
        </div>
      ) : undefined}>
      <div className="detail-title">{cell(primary, row)}</div>
      <dl className="kv detail-kv">{pairs.map(([k, v]) => <div key={k} className="kv-row"><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ add / edit form */
const initial = (f: FieldDef, row?: Row) => {
  if (row) return row[f.name] ?? (f.type === 'switch' ? false : '')
  const d = typeof f.defaultValue === 'function' ? (f.defaultValue as () => unknown)() : f.defaultValue
  return d ?? (f.type === 'switch' ? false : '')
}

export function FormSheet({ config, mode, row, onClose, onSaved }: { config: ResourceConfig; mode: 'create' | 'edit'; row?: Row; onClose: () => void; onSaved: (r: Row) => void }) {
  const toast = useToast()
  const fields = config.fields.filter((f) => !(mode === 'edit' && f.createOnly))
  const [values, setValues] = useState<Row>(() => {
    const v: Row = {}
    for (const f of fields) {
      if (f.type === 'location') { v.latitude = row?.latitude ?? ''; v.longitude = row?.longitude ?? '' } else v[f.name] = initial(f, row)
    }
    return v
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [general, setGeneral] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Row) => setValues((v) => ({ ...v, ...patch }))

  const submit = async () => {
    const errs: Record<string, string> = {}
    for (const f of fields) {
      const v = values[f.name]
      if (f.required && (v === '' || v === null || v === undefined)) errs[f.name] = 'Required'
      else if (f.validate) { const m = f.validate(v, values); if (m) errs[f.name] = m }
    }
    setErrors(errs); setGeneral('')
    if (Object.keys(errs).length) return
    const body: Row = {}
    for (const [k, v] of Object.entries(values)) if (!k.startsWith('__')) body[k] = v === '' ? null : v
    const payload = config.toPayload ? config.toPayload(body, mode) : body
    setBusy(true)
    try {
      const saved = mode === 'create'
        ? await http.post<Row>(`/${config.endpoint}/`, payload)
        : await http.patch<Row>(`/${config.endpoint}/${row![config.idKey]}/`, payload)
      clearLookups()
      toast.ok(`${config.singular} saved`)
      onSaved(saved)
    } catch (e) {
      const fe = (e as ApiError).fieldErrors ?? {}
      const mine = Object.fromEntries(Object.entries(fe).filter(([k]) => fields.some((f) => f.name === k || (f.type === 'location' && ['latitude', 'longitude'].includes(k)))))
      setErrors(mine)
      setGeneral(Object.keys(mine).length === Object.keys(fe).length && Object.keys(mine).length ? 'Check the highlighted fields.' : errorText(e))
    } finally { setBusy(false) }
  }

  return (
    <Sheet wide title={`${mode === 'create' ? 'New' : 'Edit'} ${config.singular.toLowerCase()}`} onClose={onClose}
      footer={<><Button variant="secondary" size="lg" onClick={onClose}>Cancel</Button><Button size="lg" block loading={busy} onClick={submit}>Save</Button></>}>
      <div className="form form-grid">
        {fields.map((f) => <FieldInput key={f.name} f={f} values={values} set={set} error={errors[f.name] ?? (f.type === 'location' ? errors.latitude ?? errors.longitude : undefined)} locked={mode === 'edit' && !!f.readOnlyOnEdit} row={row} />)}
      </div>
      {general && <div className="form-error" role="alert">{general}</div>}
    </Sheet>
  )
}

function FieldInput({ f, values, set, error, locked, row }: { f: FieldDef; values: Row; set: (p: Row) => void; error?: string; locked: boolean; row?: Row }) {
  const v = values[f.name] ?? ''
  const options = useLookup(f.type === 'select' && f.lookup ? f.lookup : undefined)
  const label = `${f.label}${f.required ? ' *' : ''}`
  const change = (x: unknown) => set({ [f.name]: x })
  const full = ['textarea', 'location', 'customer', 'icon'].includes(f.type ?? '') ? 'full' : ''
  const [suggesting, setSuggesting] = useState(false)

  if (f.type === 'icon') return <div className="full"><Field label={label} error={error} hint={f.help}><IconInput value={String(v)} name={String(values[f.iconFor ?? ''] ?? '')} onChange={change} /></Field></div>

  if (f.type === 'location') return <div className="full"><LocationField lat={String(values.latitude ?? '')} lng={String(values.longitude ?? '')} onChange={(latitude, longitude) => set({ latitude, longitude })} />{error && <span className="field-error">{error}</span>}</div>
  if (f.type === 'switch') {
    return <label className="switch-row"><input type="checkbox" checked={!!v} onChange={(e) => change(e.target.checked)} /><span>{f.label}</span></label>
  }
  if (f.type === 'customer') {
    return (
      <div className={full}>
        <Field label={label} error={error}>
          <CustomerField value={v ? { value: Number(v), label: String(row?.customer_name ?? values.__customer_label ?? `#${v}`) } : null} disabled={locked}
            onChange={(c, full) => {
              const patch: Row = { [f.name]: c?.value ?? '', __customer_label: c?.label }
              if (full && f.fillFromCustomer) for (const [to, from] of Object.entries(f.fillFromCustomer)) {
                const src = from.split('+').map((k) => (full as Row)[k]).filter(Boolean).join(', ')
                if (src && !values[to]) patch[to] = src
              }
              set(patch)
            }} />
        </Field>
      </div>
    )
  }
  let input: ReactNode
  const common = { className: 'input', disabled: locked, 'aria-invalid': !!error || undefined }
  switch (f.type) {
    case 'textarea': input = <textarea {...common} rows={2} value={String(v)} placeholder={f.placeholder} onChange={(e) => change(e.target.value)} />; break
    case 'select': {
      const opts: Option[] = f.options ? f.options.map((o) => ({ value: o, label: nice(o) })) : options
      input = (
        <select {...common} value={String(v)} onChange={(e) => { const raw = e.target.value; change(raw === '' ? '' : f.options ? raw : Number(raw)) }}>
          <option value="">{f.required ? 'Choose…' : '—'}</option>
          {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          {/* keep the saved value visible even if it is no longer in the active list */}
          {v !== '' && !opts.some((o) => String(o.value) === String(v)) && <option value={String(v)}>#{String(v)}</option>}
        </select>
      ); break
    }
    case 'date': input = <input {...common} type="date" value={String(v)} onChange={(e) => change(e.target.value)} />; break
    case 'time': input = <input {...common} type="time" value={String(v).slice(0, 5)} onChange={(e) => change(e.target.value)} />; break
    case 'decimal': case 'number': input = <input {...common} inputMode="decimal" value={String(v)} placeholder={f.placeholder ?? '0'} onChange={(e) => change(e.target.value)} />; break
    default: input = <input {...common} type={f.type === 'tel' ? 'tel' : f.type === 'email' ? 'email' : 'text'} inputMode={f.type === 'tel' ? 'tel' : undefined}
      value={String(v)} placeholder={f.placeholder} dir="auto" onChange={(e) => change(f.uppercase ? e.target.value.toUpperCase() : e.target.value)} />
  }
  if (f.suggest) {
    const s = f.suggest
    const source = String(values[s.from] ?? '').trim()
    input = (
      <div className="input-with-btn">
        {input}
        <button type="button" className="btn btn-secondary btn-md" disabled={!source || suggesting || locked} title={`Fill from ${s.from.replace(/_/g, ' ')}`}
          onClick={async () => { setSuggesting(true); try { const r = await s.get(source); if (r) change(r) } finally { setSuggesting(false) } }}>
          <Wand2 size={16} /><span>{suggesting ? '…' : s.label}</span>
        </button>
      </div>
    )
  }
  return <div className={full}><Field label={label} error={error} hint={f.help}>{input}</Field></div>
}

/* ------------------------------------------------------------------ helpers for configs */
export const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA') }
export const monthEnd = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toLocaleDateString('en-CA') }
export { today }
