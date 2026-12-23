import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, { clearSession, readSession, writeSession } from './api'

const AuthContext = createContext(null)
const RefreshContext = createContext({ tick: 0, bump: () => {} })

export function AuthProvider({ children }) {
  const existing = readSession()
  const [user, setUser] = useState(existing?.user || null)
  const [tick, setTick] = useState(0)
  const bump = useCallback(() => setTick((value) => value + 1), [])

  useEffect(() => {
    if (!user) return undefined
    const timer = setInterval(() => setTick((value) => value + 1), 8000)
    return () => clearInterval(timer)
  }, [user])

  const login = useCallback(async (username, password, remember) => {
    const { data } = await api.post('/api/auth/login/', { username, password })
    writeSession({ access: data.access, refresh: data.refresh, user: data.user, remember })
    setUser(data.user)
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
  }, [])

  const authValue = useMemo(() => ({ user, login, logout }), [user, login, logout])
  const refreshValue = useMemo(() => ({ tick, bump }), [tick, bump])

  return (
    <AuthContext.Provider value={authValue}>
      <RefreshContext.Provider value={refreshValue}>{children}</RefreshContext.Provider>
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}

export function useRefresh() {
  return useContext(RefreshContext)
}
