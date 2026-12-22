import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Layout from './components/Layout'
import Buyback from './pages/Buyback'
import Dashboard from './pages/Dashboard'
import Employees from './pages/Employees'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import Payments from './pages/Payments'
import Reports from './pages/Reports'
import Sellers from './pages/Sellers'
import Settings from './pages/Settings'

function Protected() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <Layout />
}

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route element={<Protected />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/buyback" element={<Buyback />} />
        <Route path="/employees" element={<Employees />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/sellers" element={<Sellers />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  )
}
