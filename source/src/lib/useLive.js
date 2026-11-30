// Live data hooks — same API as the original (useLiveShared / useLive),
// backed by Firestore onSnapshot.
import { useState, useEffect } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { fbDb, LB } from './firebase'
import { applyFilters } from './db'

export function useLiveShared(name, options = {}) {
  const [state, setState] = useState({ data: [], loading: true, error: null })

  useEffect(() => {
    setState((s) => ({ ...s, loading: true }))
    const un = onSnapshot(collection(fbDb, LB + name), (snap) => {
      let rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      rows = applyFilters(rows, options.filters || {})
      if (options.order) {
        const desc = String(options.order).startsWith('-')
        const field = desc ? String(options.order).slice(1) : String(options.order)
        rows = [...rows].sort((a, b) => {
          const av = a[field] ?? ''
          const bv = b[field] ?? ''
          const cmp = av === bv ? 0 : av < bv ? -1 : 1
          return desc ? -cmp : cmp
        })
      } else {
        rows = [...rows].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
      }
      if (options.limit) rows = rows.slice(0, options.limit)
      setState({ data: rows, loading: false, error: null })
    }, (e) => setState({ data: [], loading: false, error: e }))
    return un
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, JSON.stringify(options.filters || {}), options.order, options.limit])

  return state
}

export function useLive(name, options = {}) {
  return useLiveShared(name, options)
}
