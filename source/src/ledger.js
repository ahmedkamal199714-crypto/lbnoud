// Core ledger: movement types, balance formulas, shared-scope writes + audit log.
import { db } from './lib/db'
import { auth } from './lib/auth'
import { fmt, todayStr } from './format'

// One owner-rooted group for the whole app. Rows are readable by the owner
// (app owner / group admins) and by members holding the 'viewer' role (the partner).
export const GROUP = 'key:lbnoud'
export const VIEWER_ROLE = 'viewer'
export const SCOPE = { groupId: GROUP, visibleTo: 'role:' + VIEWER_ROLE }

export const TYPES = {
  transfer: { label: 'تحويل من سامح', short: 'تحويل', color: 'text-primary', dot: 'bg-primary', chip: 'bg-primary/15 text-primary border-primary/30' },
  sameh_withdrawal: { label: 'سحب سامح', short: 'سحب سامح', color: 'text-emerald-300', dot: 'bg-emerald-400', chip: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/30' },
  rent_payment: { label: 'دفع إيجار المحل', short: 'دفع إيجار', color: 'text-sky-300', dot: 'bg-sky-400', chip: 'bg-sky-400/10 text-sky-300 border-sky-400/30' },
  special_payment: { label: 'دفع مبلغ خاص بسامح', short: 'دفع خاص', color: 'text-violet-300', dot: 'bg-violet-400', chip: 'bg-violet-400/10 text-violet-300 border-violet-400/30' },
  expense: { label: 'مصروفات أخرى', short: 'مصروف', color: 'text-rose-300', dot: 'bg-rose-400', chip: 'bg-rose-500/10 text-rose-300 border-rose-400/30' },
}
export const TYPE_KEYS = Object.keys(TYPES)

export const DIST = [
  { key: 'ahmed', label: 'دخل أحمد', dot: 'bg-primary', color: 'text-primary' },
  { key: 'sameh', label: 'دخل سامح', dot: 'bg-emerald-400', color: 'text-emerald-400' },
  { key: 'rent', label: 'إيجار المحل', dot: 'bg-sky-400', color: 'text-sky-400' },
  { key: 'special', label: 'مبلغ خاص بسامح', dot: 'bg-violet-400', color: 'text-violet-400' },
]

export const BEARERS = { ahmed: 'أحمد', sameh: 'سامح', half: 'الاثنين بالنصف' }

export const PARTIES = [
  { key: 'ahmed', label: 'رصيد أحمد', color: 'text-primary' },
  { key: 'sameh', label: 'رصيد سامح', color: 'text-emerald-400' },
  { key: 'rent', label: 'رصيد الإيجار', color: 'text-sky-400' },
  { key: 'special', label: 'رصيد المبلغ الخاص بسامح', color: 'text-violet-400' },
  { key: 'cash', label: 'النقدية', color: 'text-amber-300' },
]

const n = (v) => Number(v || 0)
export const r2 = (v) => Math.round(n(v) * 100) / 100

export function expenseShares(amount, bearer) {
  const a = r2(amount)
  if (bearer === 'sameh') return { shareAhmed: 0, shareSameh: a }
  if (bearer === 'half') {
    const h = r2(a / 2)
    return { shareAhmed: h, shareSameh: r2(a - h) }
  }
  return { shareAhmed: a, shareSameh: 0 }
}

// ── Normalizing rows from the three sources into one movement shape ──

export function fromMovement(m) {
  return {
    id: m.id, source: 'movements', legacy: false,
    date: m.date, type: m.type, amount: n(m.amount),
    ahmed: n(m.ahmed), sameh: n(m.sameh), rent: n(m.rent), special: n(m.special),
    bearer: m.bearer || '', shareAhmed: n(m.shareAhmed), shareSameh: n(m.shareSameh),
    notes: m.notes || '', ref: m.ref || '', createdAt: m.createdAt, raw: m,
  }
}

// Old income row → a transfer whose amount equals its distribution.
export function fromEntry(e) {
  const ahmed = n(e.myProfit), sameh = n(e.partnerShare), rent = n(e.rent), special = n(e.expenses)
  return {
    id: e.id, source: 'entries', legacy: true,
    date: e.date, type: 'transfer', amount: r2(ahmed + sameh + rent + special),
    ahmed, sameh, rent, special, bearer: '', shareAhmed: 0, shareSameh: 0,
    notes: e.notes || '', ref: e.ref || '', createdAt: e.createdAt, raw: e,
  }
}

// Old expense row → mapped by the item it was deducted from.
export function fromExpense(x) {
  const amount = n(x.amount)
  const base = {
    id: x.id, source: 'expenses', legacy: true, date: x.date, amount,
    ahmed: 0, sameh: 0, rent: 0, special: 0, bearer: '', shareAhmed: 0, shareSameh: 0,
    notes: x.note || '', ref: x.ref || '', createdAt: x.createdAt, raw: x,
  }
  if (x.part === 'rent') return { ...base, type: 'rent_payment' }
  if (x.part === 'expenses') return { ...base, type: 'special_payment' }
  if (x.part === 'partnerShare') return { ...base, type: 'expense', bearer: 'sameh', shareSameh: amount }
  return { ...base, type: 'expense', bearer: 'ahmed', shareAhmed: amount }
}

// Effect of one movement on each balance.
export function delta(row) {
  const d = { ahmed: 0, sameh: 0, rent: 0, special: 0, cash: 0 }
  const a = n(row.amount)
  switch (row.type) {
    case 'transfer':
      d.ahmed = n(row.ahmed); d.sameh = n(row.sameh); d.rent = n(row.rent); d.special = n(row.special); d.cash = a
      break
    case 'sameh_withdrawal': d.sameh = -a; d.cash = -a; break
    case 'rent_payment': d.rent = -a; d.cash = -a; break
    case 'special_payment': d.special = -a; d.cash = -a; break
    case 'expense': d.ahmed = -n(row.shareAhmed); d.sameh = -n(row.shareSameh); d.cash = -a; break
    default: break
  }
  return d
}

export function describe(row) {
  const t = TYPES[row.type]?.label || 'حركة'
  return `${t} ${fmt(row.amount)} — ${row.date}`
}

const hasKeys = (o) => o && Object.keys(o).length > 0

// ── Totals (server-side aggregates, exact at any size) ──
export async function computeTotals(filters = {}) {
  const F = filters || {}
  const g = (coll, field, extra) => db.groupByShared(coll, field, { agg: 'sum', field: extra, ...(hasKeys(F) ? { filters: F } : {}), limit: 50 })
  const s = (coll, field, extra = {}) => db.sumShared(coll, field, { ...F, ...extra })
  const [byType, tA, tS, tR, tP, eA, eS, lA, lS, lR, lP, lExp, cM, cE, cX] = await Promise.all([
    g('movements', 'type', 'amount'),
    s('movements', 'ahmed', { type: 'transfer' }),
    s('movements', 'sameh', { type: 'transfer' }),
    s('movements', 'rent', { type: 'transfer' }),
    s('movements', 'special', { type: 'transfer' }),
    s('movements', 'shareAhmed', { type: 'expense' }),
    s('movements', 'shareSameh', { type: 'expense' }),
    s('entries', 'myProfit'),
    s('entries', 'partnerShare'),
    s('entries', 'rent'),
    s('entries', 'expenses'),
    g('expenses', 'part', 'amount'),
    db.countShared('movements', F),
    db.countShared('entries', F),
    db.countShared('expenses', F),
  ])
  const bt = (k) => n((byType || []).find((b) => b.key === k)?.value)
  const le = (k) => n((lExp || []).find((b) => b.key === k)?.value)

  const ahmedIn = r2(n(tA) + n(lA))
  const samehIn = r2(n(tS) + n(lS))
  const rentIn = r2(n(tR) + n(lR))
  const specialIn = r2(n(tP) + n(lP))
  const transfers = r2(bt('transfer') + n(lA) + n(lS) + n(lR) + n(lP))
  const withdrawals = r2(bt('sameh_withdrawal'))
  const rentPaid = r2(bt('rent_payment') + le('rent'))
  const specialPaid = r2(bt('special_payment') + le('expenses'))
  const expAhmed = r2(n(eA) + le('myProfit'))
  const expSameh = r2(n(eS) + le('partnerShare'))
  const expenses = r2(bt('expense') + le('myProfit') + le('partnerShare'))

  const bal = {
    ahmed: r2(ahmedIn - expAhmed),
    sameh: r2(samehIn - withdrawals - expSameh),
    rent: r2(rentIn - rentPaid),
    special: r2(specialIn - specialPaid),
  }
  const cash = r2(transfers - withdrawals - rentPaid - specialPaid - expenses)
  const balSum = r2(bal.ahmed + bal.sameh + bal.rent + bal.special)
  return {
    transfers, ahmedIn, samehIn, rentIn, specialIn, withdrawals, rentPaid, specialPaid,
    expenses, expAhmed, expSameh, bal, cash, balSum, mismatch: r2(cash - balSum),
    count: n(cM) + n(cE) + n(cX),
  }
}

// ── Same totals as computeTotals, computed from an already-loaded full row set ──
function matchOp(v, cond) {
  if (cond && typeof cond === 'object') {
    const s = v == null ? '' : String(v)
    if (cond.gte !== undefined && !(s >= cond.gte)) return false
    if (cond.gt !== undefined && !(s > cond.gt)) return false
    if (cond.lte !== undefined && !(s <= cond.lte)) return false
    if (cond.lt !== undefined && !(s < cond.lt)) return false
    if (cond.ne !== undefined && s === String(cond.ne)) return false
    if (Array.isArray(cond.in) && !cond.in.map(String).includes(s)) return false
    if (Array.isArray(cond.between) && !(s >= cond.between[0] && s <= cond.between[1])) return false
    return true
  }
  return String(v ?? '') === String(cond)
}

export function filterRows(rows, filters = {}) {
  const F = filters || {}
  const keys = Object.keys(F)
  if (!keys.length) return rows
  return rows.filter((r) => keys.every((k) => {
    const v = k === 'date' ? r.date : k === 'month' ? (r.raw?.month ?? String(r.date || '').slice(0, 7)) : r.raw?.[k]
    return matchOp(v, F[k])
  }))
}

export function totalsFromRows(rows) {
  const byType = {}
  let tA = 0, tS = 0, tR = 0, tP = 0, eA = 0, eS = 0, lA = 0, lS = 0, lR = 0, lP = 0
  const lExp = {}
  for (const r of rows) {
    if (r.source === 'movements') {
      byType[r.type] = (byType[r.type] || 0) + n(r.amount)
      if (r.type === 'transfer') { tA += n(r.ahmed); tS += n(r.sameh); tR += n(r.rent); tP += n(r.special) }
      if (r.type === 'expense') { eA += n(r.shareAhmed); eS += n(r.shareSameh) }
    } else if (r.source === 'entries') {
      lA += n(r.raw?.myProfit); lS += n(r.raw?.partnerShare); lR += n(r.raw?.rent); lP += n(r.raw?.expenses)
    } else if (r.source === 'expenses') {
      const p = r.raw?.part
      lExp[p] = (lExp[p] || 0) + n(r.raw?.amount)
    }
  }
  const bt = (k) => n(byType[k])
  const le = (k) => n(lExp[k])
  const ahmedIn = r2(tA + lA)
  const samehIn = r2(tS + lS)
  const rentIn = r2(tR + lR)
  const specialIn = r2(tP + lP)
  const transfers = r2(bt('transfer') + lA + lS + lR + lP)
  const withdrawals = r2(bt('sameh_withdrawal'))
  const rentPaid = r2(bt('rent_payment') + le('rent'))
  const specialPaid = r2(bt('special_payment') + le('expenses'))
  const expAhmed = r2(eA + le('myProfit'))
  const expSameh = r2(eS + le('partnerShare'))
  const expenses = r2(bt('expense') + le('myProfit') + le('partnerShare'))
  const bal = {
    ahmed: r2(ahmedIn - expAhmed),
    sameh: r2(samehIn - withdrawals - expSameh),
    rent: r2(rentIn - rentPaid),
    special: r2(specialIn - specialPaid),
  }
  const cash = r2(transfers - withdrawals - rentPaid - specialPaid - expenses)
  const balSum = r2(bal.ahmed + bal.sameh + bal.rent + bal.special)
  return {
    transfers, ahmedIn, samehIn, rentIn, specialIn, withdrawals, rentPaid, specialPaid,
    expenses, expAhmed, expSameh, bal, cash, balSum, mismatch: r2(cash - balSum),
    count: rows.length,
  }
}

// ── All rows in a date filter, from every source, sorted oldest → newest ──
export async function loadRows(filters = {}) {
  const [m, e, x] = await Promise.all([
    db.selectAllShared('movements', filters),
    db.selectAllShared('entries', filters),
    db.selectAllShared('expenses', filters),
  ])
  const rows = [
    ...(m || []).map(fromMovement),
    ...(e || []).map(fromEntry),
    ...(x || []).map(fromExpense),
  ]
  rows.sort((a, b) => (a.date === b.date ? String(a.createdAt || '').localeCompare(String(b.createdAt || '')) : a.date < b.date ? -1 : 1))
  return rows
}

// ── Audit log ──
function clean(obj) {
  if (!obj) return null
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'id' || k === 'createdAt' || k === 'updatedAt' || k.startsWith('_')) continue
    out[k] = v
  }
  return out
}

export async function audit(action, collection, recordId, before, after, summary) {
  const u = auth.getCurrentUser()
  try {
    await db.insertShared('audit_log', {
      action, collection, recordId: recordId || '',
      before: clean(before), after: clean(after), summary: summary || '',
      byId: u?.id || '', byName: u?.displayName || u?.email || 'غير معروف', byEmail: u?.email || '',
      at: new Date().toISOString(), date: todayStr(),
    }, undefined, SCOPE)
  } catch (e) {
    console.error('[audit] failed', e)
  }
}

// ── Writes (all audited) ──
export async function insertRecord(collection, data, summary) {
  const rec = await db.insertShared(collection, data, undefined, SCOPE)
  await audit('add', collection, rec?.id, null, { ...data }, summary)
  return rec
}

export async function updateRecord(collection, id, before, patch, summary) {
  await db.updateShared(collection, id, patch)
  await audit('edit', collection, id, before, { ...clean(before), ...patch }, summary)
}

export async function deleteRecord(collection, id, before, summary) {
  await db.deleteShared(collection, id)
  await audit('delete', collection, id, before, null, summary)
}

// Movement form data → the stored movement fields.
export function movementPayload(data) {
  const p = {
    date: data.date, month: data.date.slice(0, 7), type: data.type,
    amount: r2(data.amount), notes: data.notes || '', ref: data.ref || '',
  }
  if (data.type === 'transfer') for (const d of DIST) p[d.key] = r2(data[d.key])
  if (data.type === 'expense') Object.assign(p, { bearer: data.bearer }, expenseShares(data.amount, data.bearer))
  return p
}

export async function addMovement(data) {
  const p = movementPayload(data)
  return insertRecord('movements', p, describe(p))
}

// Edit keeps the row in its own collection and id (legacy rows included).
export async function saveMovement(row, data) {
  if (row.source === 'movements') {
    const p = movementPayload(data)
    // clear fields that no longer apply when the type changes
    for (const d of DIST) if (p[d.key] === undefined) p[d.key] = 0
    if (p.bearer === undefined) Object.assign(p, { bearer: '', shareAhmed: 0, shareSameh: 0 })
    return updateRecord('movements', row.id, row.raw, p, describe(p))
  }
  if (row.source === 'entries') {
    const patch = {
      date: data.date, month: data.date.slice(0, 7), notes: data.notes || '', ref: data.ref || '',
      myProfit: r2(data.ahmed), partnerShare: r2(data.sameh), rent: r2(data.rent), expenses: r2(data.special),
      total: r2(data.amount),
    }
    return updateRecord('entries', row.id, row.raw, patch, describe({ ...data, type: 'transfer' }))
  }
  const patch = { date: data.date, month: data.date.slice(0, 7), amount: r2(data.amount), note: data.notes || '', ref: data.ref || '' }
  return updateRecord('expenses', row.id, row.raw, patch, describe({ ...data, type: row.type }))
}

export async function removeMovement(row) {
  return deleteRecord(row.source, row.id, row.raw, describe(row))
}

// Put a deleted record back from its audit snapshot, keeping its original id.
export async function restoreFromAudit(log, { newId = false } = {}) {
  const data = clean(log.before)
  if (!data) throw new Error('مفيش نسخة محفوظة من السجل ده')
  const rec = await db.insertShared(log.collection, data, newId ? undefined : log.recordId, SCOPE)
  await audit('restore', log.collection, rec?.id || log.recordId, null, data, 'استعادة: ' + (log.summary || ''))
  return rec
}

export const COLLECTION_LABELS = {
  movements: 'الحركات', entries: 'الدخل (قديم)', expenses: 'المصروفات (قديم)', capital: 'رأس المال', audit_log: 'سجل التدقيق', access: 'الصلاحيات',
}
export const ACTION_LABELS = { add: 'إضافة', edit: 'تعديل', delete: 'حذف', restore: 'استعادة', import: 'استيراد', access: 'صلاحيات', backup: 'نسخة احتياطية' }
