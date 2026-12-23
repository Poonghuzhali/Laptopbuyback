import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { getItem, setItem } from './storage';

let authToken = '';
let baseOverride = '';

const PRODUCTION_API_URL = 'https://lappify-api.onrender.com';
const PRODUCTION_ADMIN_URL = 'https://lappify-web.onrender.com';

function localDevApiUrl() {
  const hostUri = Constants.expoGoConfig?.debuggerHost || Constants.expoConfig?.hostUri || '';
  const host = hostUri.split(':')[0];
  if (host) return `http://${host}:8000`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000';
  return 'http://127.0.0.1:8000';
}

function configuredApiUrl() {
  const fromExtra = Constants.expoConfig?.extra?.apiUrl || '';
  const fromEnv = process.env.EXPO_PUBLIC_API_URL || '';
  const direct = (fromExtra || fromEnv).replace(/\/$/, '');
  if (direct) return direct;
  if (!__DEV__) return PRODUCTION_API_URL;
  return '';
}

function configuredAdminUrl() {
  const fromExtra = Constants.expoConfig?.extra?.adminUrl || '';
  const fromEnv = process.env.EXPO_PUBLIC_ADMIN_URL || '';
  const direct = (fromExtra || fromEnv).replace(/\/$/, '');
  if (direct) return direct;
  if (!__DEV__) return PRODUCTION_ADMIN_URL;
  return '';
}

export async function initApiBase() {
  if (baseOverride) return baseOverride;

  const direct = configuredApiUrl();
  if (direct) {
    baseOverride = direct;
    return baseOverride;
  }

  const adminUrl = configuredAdminUrl();
  if (adminUrl) {
    try {
      const res = await fetch(`${adminUrl}/api-config.json`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const apiUrl = (data.apiUrl || '').replace(/\/$/, '');
        if (apiUrl) {
          baseOverride = apiUrl;
          return baseOverride;
        }
      }
    } catch {
      /* fall through to local dev */
    }
  }

  baseOverride = localDevApiUrl();
  return baseOverride;
}

export function resolveApiUrl() {
  return baseOverride || configuredApiUrl() || localDevApiUrl();
}

export function setAuthToken(token) {
  authToken = token || '';
}

export const api = axios.create({ timeout: 20000 });

api.interceptors.request.use((config) => {
  config.baseURL = resolveApiUrl();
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
      const { data } = await axios.post(`${resolveApiUrl()}/api/auth/refresh/`, { refresh }, { timeout: 20000 });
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