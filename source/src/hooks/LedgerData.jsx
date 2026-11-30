import { createContext, useContext, useEffect, useState } from 'react'
import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { dropCachedReads } from '../lib/_live-refresh'
import { onRealtimeResync } from '../lib/_realtime-share'
import { loadRows } from '../ledger'

// One shared copy of every ledger row for the whole app.
// - Shows the last copy saved on this device instantly (a display cache only — the database stays the source).
// - Loads the full set ONCE on open, then again only when a ledger row is added / edited / deleted.
// - Returning to the app reloads at most once every 60s (catches changes missed while the phone slept).
const COLLS = ['movements', 'entries', 'expenses']
const CACHE_VER = 'v1'
const cacheKey = () => `lbnoud-ledger-${CACHE_VER}:${auth.getCurrentUser()?.id || 'anon'}`

function readCache() {
  try {
    const raw = localStorage.getItem(cacheKey())
    const rows = raw ? JSON.parse(raw) : null
    return Array.isArray(rows) ? rows : null
  } catch { return null }
}
function writeCache(rows) {
  try { localStorage.setItem(cacheKey(), JSON.stringify(rows)) } catch { /* full storage: just skip the cache */ }
}

const LedgerDataContext = createContext({ rows: [], loading: true, error: null, version: 0 })

export function LedgerDataProvider({ children }) {
  const [state, setState] = useState(() => {
    const cached = readCache()
    return cached ? { rows: cached, loading: false, error: null, version: 1 } : { rows: [], loading: true, error: null, version: 0 }
  })

  useEffect(() => {
    let alive = true
    let busy = false
    let again = false
    let timer = null
    let lastLoadAt = 0
    let noticeAt = 0

    const load = async (fresh) => {
      if (busy) { again = true; return }
      busy = true
      lastLoadAt = Date.now()
      if (fresh) for (const c of COLLS) dropCachedReads(c, noticeAt)
      try {
        const rows = await loadRows({})
        if (alive) {
          setState((s) => ({ rows, loading: false, error: null, version: s.version + 1 }))
          writeCache(rows)
        }
      } catch (e) {
        // Keep the last good copy on screen; only surface the error if nothing is loaded yet.
        if (alive) setState((s) => ({ ...s, loading: false, error: s.rows.length ? null : e }))
      } finally {
        busy = false
        if (again && alive) { again = false; setTimeout(() => load(true), 300) }
      }
    }

    // A change in any ledger collection → one coalesced reload.
    const onChange = () => {
      if (!alive) return
      noticeAt = Date.now()
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { timer = null; load(true) }, 400)
    }
    const subs = COLLS.map((c) => db.subscribeShared(c, onChange))

    // Recovery after sleep / offline / a dropped live connection — throttled.
    const recover = () => { if (Date.now() - lastLoadAt > 60000) onChange() }
    const onVisible = () => { if (document.visibilityState === 'visible') recover() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', recover)
    const offResync = onRealtimeResync(onChange)

    load(false) // initial load, no delay

    return () => {
      alive = false
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', recover)
      try { offResync() } catch { /* ignore */ }
      for (const s of subs) { try { s?.unsubscribe?.() } catch { /* ignore */ } }
    }
  }, [])

  return <LedgerDataContext.Provider value={state}>{children}</LedgerDataContext.Provider>
}

export function useLedgerData() {
  return useContext(LedgerDataContext)
}
