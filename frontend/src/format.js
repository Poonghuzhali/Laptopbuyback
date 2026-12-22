export function inr(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`
}

export function inrCompact(value) {
  const amount = Number(value || 0)
  if (amount >= 10000000) return `₹ ${(amount / 10000000).toFixed(2)} Cr`
  if (amount >= 100000) return `₹ ${(amount / 100000).toFixed(2)} L`
  return inr(amount)
}

export function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

export const DASHBOARD_STATUS = {
  new: { bg: '#FEE2E2', color: '#EF4444', label: 'New Requests' },
  under_admin_review: { bg: '#FFEDD5', color: '#F97316', label: 'Under Admin Review' },
  verification_pending: { bg: '#FEF3C7', color: '#D97706', label: 'Verification Pending' },
  price_revision: { bg: '#ECFCCB', color: '#65A30D', label: 'Price Revision' },
  final_price_pending: { bg: '#E0F2FE', color: '#0284C7', label: 'Final Price Pending' },
  completed: { bg: '#D1FAE5', color: '#059669', label: 'Completed' },
}

export const WORKFLOW_STATUS = {
  new: { bg: '#E0F2FE', color: '#0284C7', label: 'New' },
  under_admin_review: { bg: '#FEF3C7', color: '#D97706', label: 'Under Admin Review' },
  employee_assigned: { bg: '#DBEAFE', color: '#2563EB', label: 'Employee Assigned' },
  verification_pending: { bg: '#FEF3C7', color: '#D97706', label: 'Verification Pending' },
  verification_completed: { bg: '#D1FAE5', color: '#059669', label: 'Verification Completed' },
  price_revision: { bg: '#ECFCCB', color: '#65A30D', label: 'Price Revision' },
  price_revision_requested: { bg: '#FEE2E2', color: '#EF4444', label: 'Price Revision Requested' },
  final_price_pending: { bg: '#E0F2FE', color: '#0284C7', label: 'Final Price Pending' },
  acceptance: { bg: '#E0F2FE', color: '#0284C7', label: 'Acceptance' },
  pending_review: { bg: '#FFEDD5', color: '#F97316', label: 'Pending Review' },
  completed: { bg: '#D1FAE5', color: '#059669', label: 'Completed' },
  rejected: { bg: '#FEE2E2', color: '#EF4444', label: 'Rejected' },
}

export const CHART_COLORS = {
  new: '#EF4444',
  under_admin_review: '#F97316',
  verification_pending: '#D97706',
  price_revision: '#84CC16',
  final_price_pending: '#38BDF8',
  completed: '#10B981',
}

export function errorText(error, fallback) {
  return error?.response?.data?.detail || fallback
}
