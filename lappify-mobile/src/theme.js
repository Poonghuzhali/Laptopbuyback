export const colors = {
  orange: '#F25C19',
  orangeDark: '#E24E10',
  navy: '#1E293B',
  muted: '#64748B',
  peach: '#FFF1EB',
  blueSoft: '#EFF6FF',
  employee: '#2563EB',
  indigo: '#4361EE',
  indigoDeep: '#3B5BDB',
  page: '#FFF7F4',
  card: '#FFFFFF',
  line: '#E8EDF3',
  field: '#F7F8FB',
  placeholder: '#94A3B8',
  green: '#16A34A',
  greenSoft: '#ECFDF3',
  danger: '#DC2626',
  slate: '#475569',
};

export function inr(value) {
  const amount = Number(value || 0);
  try {
    return `₹${amount.toLocaleString('en-IN')}`;
  } catch {
    return `₹${amount}`;
  }
}

export function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning,';
  if (hour < 17) return 'Good Afternoon,';
  return 'Good Evening,';
}

export function firstName(name) {
  return (name || 'there').trim().split(/\s+/)[0];
}

export function errorText(error, fallback) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(detail)) return detail.map((item) => item?.toString?.() || '').filter(Boolean).join(' ');
  if (error?.code === 'ECONNABORTED' || error?.message?.includes('timeout')) {
    return 'The live server is waking up. Wait about 30 seconds and try again.';
  }
  if (error?.message === 'Network Error') {
    return 'Cannot reach the live Vetri Buyback API. Use mobile data/Wi‑Fi and the latest APK (this app talks to Render, not localhost:8000).';
  }
  return fallback;
}
