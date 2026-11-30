import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Keep the browser chrome color in sync with the app's background.
;(() => {
  function sync() {
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()
      const parts = raw.split(/[\s,]+/).map(Number)
      if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
        const meta = document.querySelector('meta[name="theme-color"]')
        if (meta) meta.setAttribute('content', `rgb(${parts[0]}, ${parts[1]}, ${parts[2]})`)
      }
    } catch { /* ignore */ }
  }
  sync()
})()

ReactDOM.createRoot(document.getElementById('root')).render(<App />)
