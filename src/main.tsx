import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import './classic.css'
import { initNative } from './native'

// No-op on web; configures the native status bar / splash on iOS & Android.
initNative()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter useTransitions={false}>
      <App />
    </HashRouter>
  </React.StrictMode>,
)
