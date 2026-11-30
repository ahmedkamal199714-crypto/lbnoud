// Shared helpers for the income ledger

export const CURRENCY = 'ج.م'

export function fmt(n) {
  const v = Number(n || 0)
  return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

export function todayStr() {
  // local YYYY-MM-DD
  const d = new Date()
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10)
}

export function monthOf(dateStr) {
  return (dateStr || '').slice(0, 7)
}

export function currentMonth() {
  return todayStr().slice(0, 7)
}

export function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number)
  if (!y || !m) return ym
  return new Date(y, m - 1, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric', numberingSystem: 'latn' })
}

export function dayLabel(dateStr) {
  const d = new Date(dateStr + 'T12:00:00')
  if (isNaN(d)) return dateStr
  const today = todayStr()
  if (dateStr === today) return 'اليوم'
  const yest = new Date(Date.now() - 86400000)
  const yOff = yest.getTimezoneOffset()
  const yestStr = new Date(yest.getTime() - yOff * 60000).toISOString().slice(0, 10)
  if (dateStr === yestStr) return 'أمس'
  return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', numberingSystem: 'latn' })
}

// Income items. Expenses live in their own list (collection 'expenses'),
// each expense row has `part` = the income item it is deducted from.
export const PARTS = [
  { key: 'myProfit', label: 'دخل احمد', expLabel: 'مصروفات احمد', color: 'text-primary', dot: 'bg-primary' },
  { key: 'partnerShare', label: 'دخل سامح', expLabel: 'مصروفات سامح', color: 'text-emerald-400', dot: 'bg-emerald-400' },
  { key: 'rent', label: 'الإيجار', expLabel: 'مصروفات الإيجار', color: 'text-sky-400', dot: 'bg-sky-400' },
  { key: 'expenses', label: 'دخل خاص بسامح', expLabel: 'مصروفات دخل سامح الخاص', color: 'text-rose-400', dot: 'bg-rose-400' },
]

export const partByKey = (k) => PARTS.find((p) => p.key === k)

// Capital is tracked separately — never part of the income total.
export const CAPITAL = { key: 'capital', label: 'رأس المال', color: 'text-amber-400', dot: 'bg-amber-400' }

export const num = (v) => Number(v || 0)

// Total income of one entry (capital excluded).
export function entryTotal(e) {
  return PARTS.reduce((s, p) => s + num(e[p.key]), 0)
}
