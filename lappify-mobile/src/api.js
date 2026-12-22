import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { getItem, setItem } from './storage';

let authToken = '';

export function setAuthToken(token) {
  authToken = token || '';
}

export function resolveApiUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  const hostUri = Constants.expoGoConfig?.debuggerHost || Constants.expoConfig?.hostUri || '';
  const host = hostUri.split(':')[0];
  if (host) return `http://${host}:8000`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000';
  return 'http://127.0.0.1:8000';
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
