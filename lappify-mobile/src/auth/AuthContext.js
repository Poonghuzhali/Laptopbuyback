import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { api, initApiBase, setAuthToken } from '../api';
import { deleteItem, getItem, setItem } from '../storage';

const AuthContext = createContext(null);

async function persistSession(payload, previousRefresh) {
  const refresh = payload.refresh || previousRefresh || '';
  await setItem('accessToken', payload.access);
  if (refresh) await setItem('refreshToken', refresh);
  await setItem('userRole', payload.role);
  await setItem('userJson', JSON.stringify(payload.user));
  setAuthToken(payload.access);
  return { access: payload.access, refresh, role: payload.role, user: payload.user };
}

export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null);
  const [needsKyc, setNeedsKyc] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await initApiBase();
        const access = await getItem('accessToken');
        const refresh = await getItem('refreshToken');
        const role = await getItem('userRole');
        const raw = await getItem('userJson');
        if (access && role && raw) {
          setAuthToken(access);
          const next = { access, refresh, role, user: JSON.parse(raw) };
          if (alive) setSession(next);
          try {
            const { data } = await api.get('/api/mobile/session/');
            const confirmed = await persistSession({ ...data, access, refresh }, refresh);
            if (alive) setSession(confirmed);
          } catch (error) {
            if (error?.response?.status === 401 || error?.response?.status === 403) {
              await clearStored();
              if (alive) setSession(null);
            }
          }
        }
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const clearStored = async () => {
    setAuthToken('');
    await Promise.all(['accessToken', 'refreshToken', 'userRole', 'userJson'].map((key) => deleteItem(key)));
  };

  const value = useMemo(() => ({
    ready,
    session,
    needsKyc,
    async login(role, identifier, password) {
      await initApiBase();
      const { data } = await api.post('/api/auth/mobile-login/', { role, identifier, password });
      const next = await persistSession(data);
      setNeedsKyc(false);
      setSession(next);
      return next;
    },
    async register(form) {
      await initApiBase();
      const { data } = await api.post('/api/auth/vendor-register/', form);
      const next = await persistSession(data);
      setNeedsKyc(true);
      setSession(next);
      return next;
    },
    async finishKyc() {
      setNeedsKyc(false);
    },
    updateUser(user) {
      setSession((current) => {
        if (!current) return current;
        setItem('userJson', JSON.stringify(user));
        return { ...current, user };
      });
    },
    async logout() {
      await clearStored();
      setNeedsKyc(false);
      setSession(null);
    },
  }), [ready, session, needsKyc]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
