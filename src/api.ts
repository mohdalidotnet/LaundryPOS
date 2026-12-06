import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiError, Page, Row } from './types'

/** Same Django API as the main app; the POS keeps its own session (separate token keys). */
const ACCESS = 'pos.access'
const REFRESH = 'pos.refresh'
export const tokens = {
  get access() { return localStorage.getItem(ACCESS) },
  get refresh() { return localStorage.getItem(REFRESH) },
  set(access: string, refresh: string) { localStorage.setItem(ACCESS, access); localStorage.setItem(REFRESH, refresh) },
  clear() { localStorage.removeItem(ACCESS); localStorage.removeItem(REFRESH) },
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  if (tokens.access) config.headers.Authorization = `Bearer ${tokens.access}`
  return config
})

let refreshing: Promise<string | null> | null = null
let onExpired: () => void = () => {}
export const setExpiredHandler = (fn: () => void) => { onExpired = fn }

async function refreshAccess(): Promise<string | null> {
  if (!tokens.refresh) return null
  try {
    const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh/`, { refresh: tokens.refresh })
    tokens.set(data.access, data.refresh)
    return data.access as string
  } catch { return null }
}

api.interceptors.response.use((r) => r, async (error: AxiosError) => {
  const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined
  if (error.response?.status === 401 && original && !original._retry && !(original.url ?? '').includes('/auth/')) {
    original._retry = true
    refreshing ??= refreshAccess().finally(() => { setTimeout(() => { refreshing = null }, 0) })
    const token = await refreshing
    if (token) { original.headers.Authorization = `Bearer ${token}`; return api(original) }
    tokens.clear(); onExpired()
  }
  const data = error.response?.data
  if (data instanceof Blob && data.type.includes('json')) {
    try { (error.response as { data: unknown }).data = JSON.parse(await data.text()) } catch { /* keep */ }
  }
  return Promise.reject(toApiError(error))
})

function flatten(details: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  if (!details || typeof details !== 'object') return out
  for (const [k, v] of Object.entries(details as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (Array.isArray(v) && v.every((x) => typeof x === 'string')) out[key] = v.join(' ')
    else if (typeof v === 'string') out[key] = v
    else Object.assign(out, flatten(v, key))
  }
  return out
}

function toApiError(e: AxiosError<any>): ApiError {
  if (!e.response) return { status: 0, message: 'Cannot reach the server. Check the connection.', fieldErrors: {} }
  const err = e.response.data?.error
  return {
    status: e.response.status,
    message: err?.message ?? e.response.data?.detail ?? `Request failed (${e.response.status})`,
    fieldErrors: flatten(err?.details),
  }
}

/** Field errors first (they say what to fix), else the message. */
export const errorText = (e: unknown) => {
  const err = e as ApiError
  const fields = Object.values(err?.fieldErrors ?? {}).filter(Boolean)
  return fields.length ? fields.join(' ') : err?.message || 'Something went wrong.'
}

export const http = {
  get: <T>(url: string, params?: Row) => api.get<T>(url, { params }).then((r) => r.data),
  post: <T>(url: string, body?: unknown) => api.post<T>(url, body).then((r) => r.data),
  put: <T>(url: string, body?: unknown) => api.put<T>(url, body).then((r) => r.data),
  patch: <T>(url: string, body?: unknown) => api.patch<T>(url, body).then((r) => r.data),
  del: (url: string) => api.delete(url).then(() => undefined),
}

export interface Option { value: number | string; label: string; [k: string]: unknown }
const lookupCache = new Map<string, Promise<Option[]>>()
/** /lookups/<name>/ pick lists, cached for the session (customers are searched, so never cached). */
export function lookup(name: string, params: Row = {}) {
  const key = `${name}?${JSON.stringify(params)}`
  if (name === 'customers' || !lookupCache.has(key)) {
    const p = http.get<Option[]>(`/lookups/${name}/`, { limit: 200, ...params })
    if (name === 'customers') return p
    lookupCache.set(key, p.catch((e) => { lookupCache.delete(key); throw e }))
  }
  return lookupCache.get(key)!
}
export const clearLookups = (name?: string) => {
  for (const k of [...lookupCache.keys()]) if (!name || k.startsWith(`${name}?`)) lookupCache.delete(k)
}

/** List endpoints are paginated ({results}) unless pagination is off for that view. */
export const list = <T>(url: string, params?: Row) =>
  http.get<Page<T> | T[]>(url, params).then((d) => (Array.isArray(d) ? d : d.results))

/** PDF (80 mm receipt) as an object URL, for the print frame. */
export async function pdfUrl(url: string) {
  const res = await api.get(url, { responseType: 'blob' })
  return URL.createObjectURL(new Blob([res.data as BlobPart], { type: 'application/pdf' }))
}

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`)
