import { useMemo } from 'react'
import { filterRows, totalsFromRows } from '../ledger'
import { useLedgerData } from './LedgerData'

// Changes only when the shared ledger copy has been reloaded after a real change.
export function useLedgerTick() {
  const { version } = useLedgerData()
  return [version]
}

export function useTotals(filters) {
  const { rows, loading, error } = useLedgerData()
  const key = JSON.stringify(filters || {})
  const totals = useMemo(
    () => (loading && !rows.length ? null : totalsFromRows(filterRows(rows, filters || {}))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, loading, key],
  )
  return { totals, loading: loading && !rows.length, error }
}

export function useRows(filters) {
  const { rows, loading, error } = useLedgerData()
  const key = JSON.stringify(filters || {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const out = useMemo(() => filterRows(rows, filters || {}), [rows, key])
  return { rows: out, loading: loading && !rows.length, error }
}

export function rangeFilter(from, to) {
  const d = {}
  if (from) d.gte = from
  if (to) d.lte = to
  return Object.keys(d).length ? { date: d } : {}
}
