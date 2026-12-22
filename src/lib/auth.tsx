import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { closeLive } from './live'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { api, session, setUnauthorizedHandler } from './api'

interface AuthState {
  token: string | null
  name: string | null
  expired: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(session.token)
  const [name, setName] = useState<string | null>(session.name)
  const [expired, setExpired] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const logout = useCallback(() => {
    session.clear()
    closeLive()
    setToken(null)
    setName(null)
    queryClient.clear()
    navigate('/login', { replace: true })
  }, [navigate, queryClient])

  // Any API call that comes back 401 (expired / invalid login) signs the user out.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setExpired(true)
      logout()
    })
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const login = useCallback(async (username: string, password: string) => {
    const res = await api<{ token: string; name: string }>('/users/login', {
      method: 'POST',
      body: { username, password },
    })
    session.save(res.token, res.name ?? username)
    setToken(res.token)
    setName(res.name ?? username)
    setExpired(false)
  }, [])

  const value = useMemo(() => ({ token, name, expired, login, logout }), [token, name, expired, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
