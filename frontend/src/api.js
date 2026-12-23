import axios from 'axios'

const viteApi = (import.meta.env.VITE_API_URL || 'https://lappify-api.onrender.com').replace(/\/$/, '')

export function readSession() {
  for (const store of [localStorage, sessionStorage]) {
    const access = store.getItem('access')
    const refresh = store.getItem('refresh')
    const raw = store.getItem('user')
    if (access && refresh && raw) {
      return { access, refresh, user: JSON.parse(raw), persistent: store === localStorage }
    }
  }
  return null
}

export function writeSession({ access, refresh, user, remember }) {
  currentAccess = access || ''
  const keep = remember ? localStorage : sessionStorage
  const drop = remember ? sessionStorage : localStorage
  ;['access', 'refresh', 'user'].forEach((key) => drop.removeItem(key))
  keep.setItem('access', access)
  keep.setItem('refresh', refresh)
  keep.setItem('user', JSON.stringify(user))
}

export function clearSession() {
  currentAccess = ''
  for (const store of [localStorage, sessionStorage]) {
    ;['access', 'refresh', 'user'].forEach((key) => store.removeItem(key))
  }
}

let currentAccess = readSession()?.access || ''

function updateAccess(access) {
  currentAccess = access || ''
  const session = readSession()
  if (!session || !access) return
  const store = session.persistent ? localStorage : sessionStorage
  store.setItem('access', access)
}

function currentBaseUrl() {
  return (api.defaults.baseURL ?? '').replace(/\/$/, '')
}

const api = axios.create({ baseURL: viteApi || (import.meta.env.DEV ? '' : '') })

export async function initApi() {
  const baked = viteApi
  if (baked) {
    api.defaults.baseURL = baked
    return baked
  }

  try {
    const res = await fetch('/api-config.json', { cache: 'no-store' })
    if (res.ok) {
      const data = await res.json()
      const fromFile = (data.apiUrl ?? '').replace(/\/$/, '')
      if (fromFile) {
        api.defaults.baseURL = fromFile
        return fromFile
      }
    }
  } catch {
    /* local dev or first deploy */
  }

  if (import.meta.env.DEV) {
    api.defaults.baseURL = ''
    return ''
  }

  throw new Error(
    'API URL is not configured. Deploy lappify-api first, then redeploy lappify-web (or set VITE_API_URL).',
  )
}

api.interceptors.request.use((config) => {
  const token = currentAccess || readSession()?.access
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

let refreshing = null

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const url = String(original?.url || '')
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/refresh') &&
      !url.includes('/auth/forgot-password') &&
      !url.includes('/auth/reset-password')
    ) {
      original._retry = true
      const session = readSession()
      if (!session) return Promise.reject(error)
      try {
        const base = currentBaseUrl()
        refreshing = refreshing || axios.post(`${base}/api/auth/refresh/`, { refresh: session.refresh })
        const { data } = await refreshing
        refreshing = null
        updateAccess(data.access)
        if (data.refresh) {
          const session = readSession()
          if (session) {
            const store = session.persistent ? localStorage : sessionStorage
            store.setItem('refresh', data.refresh)
          }
        }
        original.headers.set('Authorization', `Bearer ${data.access}`)
        return api(original).catch((retryError) => {
          if (retryError?.response?.status === 401) {
            currentAccess = ''
            clearSession()
            if (window.location.pathname !== '/login') window.location.href = '/login'
          }
          return Promise.reject(retryError)
        })
      } catch (refreshError) {
        refreshing = null
        currentAccess = ''
        clearSession()
        if (window.location.pathname !== '/login') window.location.href = '/login'
        return Promise.reject(refreshError)
      }
    }
    return Promise.reject(error)
  },
)

export default api

export async function downloadCsv(path, filename) {
  const response = await api.get(path, { responseType: 'blob' })
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}