import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './auth'
import { initApi } from './api'
import './index.css'

async function bootstrap() {
  try {
    await initApi()
  } catch (err) {
    const root = document.getElementById('root')
    if (root) {
      root.innerHTML = `<div style="font-family:system-ui;padding:2rem;max-width:36rem;margin:auto;color:#0f172a">
        <h1 style="font-size:1.25rem;margin-bottom:0.5rem">Vetri Buyback admin</h1>
        <p>${err?.message || 'Could not load API settings.'}</p>
      </div>`
    }
    return
  }

  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </React.StrictMode>,
  )
}

bootstrap()