import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { http, setExpiredHandler, tokens } from './api'
import type { MenuModule, Profile, ScreenRight } from './types'

/** Roles the POS is for. Others are told to use the main app. Branch managers use the counter screens; what they
 *  see follows their screen rights, like counter staff. */
export const POS_ROLES: Record<string, 'counter' | 'driver'> = { COUNTER_STAFF: 'counter', BRANCH_MANAGER: 'counter', DRIVER: 'driver' }

interface AuthState {
  user: Profile | null
  loading: boolean
  mode: 'counter' | 'driver' | null
  can: (path: string, right?: 'view' | 'add' | 'edit' | 'delete') => boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [screens, setScreens] = useState<ScreenRight[]>([])
  const [loading, setLoading] = useState(true)

  const apply = (u: Profile | null, menu: MenuModule[] = []) => { setUser(u); setScreens(menu.flatMap((m) => m.screens)) }

  useEffect(() => {
    setExpiredHandler(() => apply(null))
    if (!tokens.access) { setLoading(false); return }
    http.get<{ user: Profile; menu: MenuModule[] }>('/auth/me/')
      .then((d) => apply(d.user, d.menu))
      .catch(() => { tokens.clear(); apply(null) })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const s = await http.post<{ access: string; refresh: string; user: Profile; menu: MenuModule[] }>('/auth/login/', { username, password })
    tokens.set(s.access, s.refresh)
    apply(s.user, s.menu)
  }, [])

  const logout = useCallback(async () => {
    try { if (tokens.refresh && tokens.access) await http.post('/auth/logout/', { refresh: tokens.refresh }) } catch { /* offline: still sign out */ }
    tokens.clear(); apply(null)
  }, [])

  const can = useCallback((path: string, right: 'view' | 'add' | 'edit' | 'delete' = 'view') => {
    const s = screens.find((x) => x.ui_path === path)
    return !!s && s.can_view && !!s[`can_${right}` as keyof ScreenRight]
  }, [screens])

  const value = useMemo<AuthState>(() => ({
    user, loading, can, login, logout, mode: user ? POS_ROLES[user.role_code] ?? null : null,
  }), [user, loading, can, login, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside AuthProvider')
  return c
}
