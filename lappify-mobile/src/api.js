import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { getItem, setItem } from './storage';

let authToken = '';
let baseOverride = '';

export const PRODUCTION_API_URL = 'https://lappify-api.onrender.com';
export const PRODUCTION_ADMIN_URL = 'https://lappify-web.onrender.com';

function useLocalApi() {
  return process.env.EXPO_PUBLIC_USE_LOCAL_API === '1';
}

function localDevApiUrl() {
  const hostUri = Constants.expoGoConfig?.debuggerHost || Constants.expoConfig?.hostUri || '';
  const host = hostUri.split(':')[0];
  if (host && host !== '127.0.0.1' && host !== 'localhost') return `http://${host}:8000`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000';
  return 'http://127.0.0.1:8000';
}

function configuredApiUrl() {
  if (useLocalApi()) return localDevApiUrl();
  const fromExtra = (Constants.expoConfig?.extra?.apiUrl || '').replace(/\/$/, '');
  if (fromExtra.startsWith('http://127.') || fromExtra.includes(':8000')) return PRODUCTION_API_URL;
  if (fromExtra.startsWith('https://')) return fromExtra;
  const fromEnv = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
  if (fromEnv.startsWith('https://')) return fromEnv;
  return PRODUCTION_API_URL;
}

function configuredAdminUrl() {
  const fromExtra = (Constants.expoConfig?.extra?.adminUrl || '').replace(/\/$/, '');
  if (fromExtra.startsWith('https://')) return fromExtra;
  const fromEnv = (process.env.EXPO_PUBLIC_ADMIN_URL || '').replace(/\/$/, '');
  if (fromEnv.startsWith('https://')) return fromEnv;
  return PRODUCTION_ADMIN_URL;
}

async function wakeApi(base) {
  const url = `${base}/api/health/`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
}

export async function initApiBase() {
  const direct = configuredApiUrl();
  baseOverride = direct;
  await setItem('apiBase', direct);
  await wakeApi(direct);
  return baseOverride;
}

export function resolveApiUrl() {
  return baseOverride || configuredApiUrl() || PRODUCTION_API_URL;
}

export function setAuthToken(token) {
  authToken = token || '';
}

export const api = axios.create({ timeout: 90000 });

api.interceptors.request.use((config) => {
  config.baseURL = resolveApiUrl();
  config.timeout = config.timeout || 90000;
  if (authToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const url = original?.url || '';
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/mobile-login') || url.includes('/auth/vendor-register') || url.includes('/auth/vendor-send-otp') || url.includes('/auth/refresh') || url.includes('/auth/forgot-password') || url.includes('/auth/reset-password');
    if (error.response?.status !== 401 || !original || original._retry || isAuthCall) {
      return Promise.reject(error);
    }
    original._retry = true;
    const refresh = await getItem('refreshToken');
    if (!refresh) return Promise.reject(error);
    try {
      const { data } = await axios.post(`${resolveApiUrl()}/api/auth/refresh/`, { refresh }, { timeout: 90000 });
      authToken = data.access;
      await setItem('accessToken', data.access);
      original.headers = original.headers || {};
      original.headers.Authorization = `Bearer ${data.access}`;
      return api(original);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);

export { configuredAdminUrl };
