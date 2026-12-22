import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { api, platformSession, setPlatformUnauthorizedHandler } from '../lib/api'

interface PlatformAuth {
  token: string | null
  name: string | null
  expired: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}
const Ctx = createContext<PlatformAuth | null>(null)

export function PlatformAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(platformSession.token)
  const [name, setName] = useState(platformSession.name)
  const [expired, setExpired] = useState(false)
  const navigate = useNavigate()
  const qc = useQueryClient()

  const logout = useCallback(() => {
    platformSession.clear()
    setToken(null)
    setName(null)
    qc.removeQueries({ queryKey: ['platform'] })
    navigate('/platform/login', { replace: true })
  }, [navigate, qc])

  useEffect(() => {
    setPlatformUnauthorizedHandler(() => {
      setExpired(true)
      logout()
    })
    return () => setPlatformUnauthorizedHandler(null)
  }, [logout])

  const login = useCallback(async (username: string, password: string) => {
    const res = await api<{ token: string; name?: string } | string>('/main/employee/auth', { method: 'POST', body: { username, password } })
    // Older backends return the token as plain text
    const t = typeof res === 'string' ? res : res.token
    const n = typeof res === 'string' ? username : (res.name ?? username)
    platformSession.save(t, n)
    setToken(t)
    setName(n)
    setExpired(false)
  }, [])

  const value = useMemo(() => ({ token, name, expired, login, logout }), [token, name, expired, login, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePlatformAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('usePlatformAuth outside PlatformAuthProvider')
  return c
}
