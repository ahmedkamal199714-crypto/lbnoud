// db — same API the app was built against (db.*Shared), backed by Firestore.
// Collections live under the lb_ prefix; scope options (groupId/visibleTo) are
// accepted for compatibility — access is enforced by Firestore rules instead.
import {
  collection, doc, getDocs, getDoc, setDoc, addDoc, updateDoc, deleteDoc,
  writeBatch, onSnapshot,
} from 'firebase/firestore'
import { fbDb, LB } from './firebase'

const coll = (name) => collection(fbDb, LB + name)
const ref = (name, id) => doc(fbDb, LB + name, id)

const newId = () =>
  (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10))

// ── Filter grammar (same operators as the original backend) ──
function matchOp(v, cond) {
  if (cond && typeof cond === 'object') {
    const s = v == null ? '' : String(v)
    if (cond.gte !== undefined && !(s >= String(cond.gte))) return false
    if (cond.gt !== undefined && !(s > String(cond.gt))) return false
    if (cond.lte !== undefined && !(s <= String(cond.lte))) return false
    if (cond.lt !== undefined && !(s < String(cond.lt))) return false
    if (cond.ne !== undefined && s === String(cond.ne)) return false
    if (Array.isArray(cond.in) && !cond.in.map(String).includes(s)) return false
    if (Array.isArray(cond.between) && !(s >= String(cond.between[0]) && s <= String(cond.between[1]))) return false
    return true
  }
  return String(v ?? '') === String(cond)
}

export function applyFilters(rows, filters = {}) {
  const keys = Object.keys(filters || {})
  if (!keys.length) return rows
  return rows.filter((r) => keys.every((k) => matchOp(r[k], filters[k])))
}

function applyOrder(rows, order) {
  if (!order) return rows
  const desc = String(order).startsWith('-')
  const field = desc ? String(order).slice(1) : String(order)
  return [...rows].sort((a, b) => {
    const av = a[field] ?? ''
    const bv = b[field] ?? ''
    const cmp = av === bv ? 0 : av < bv ? -1 : 1
    return desc ? -cmp : cmp
  })
}

async function readAll(name) {
  const snap = await getDocs(coll(name))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export const db = {
  // ── Reads ──
  async selectShared(name, filters = {}, options = {}) {
    let rows = applyFilters(await readAll(name), filters)
    rows = applyOrder(rows, options.order || 'createdAt')
    const offset = options.offset || 0
    const limit = options.limit ?? 200
    return rows.slice(offset, offset + limit)
  },

  async selectAllShared(name, filters = {}, options = {}) {
    let rows = applyFilters(await readAll(name), filters)
    rows = applyOrder(rows, 'createdAt')
    return rows
  },

  async getShared(name, id) {
    const d = await getDoc(ref(name, id))
    return d.exists() ? { id: d.id, ...d.data() } : null
  },

  async countShared(name, filters = {}) {
    return applyFilters(await readAll(name), filters).length
  },

  async sumShared(name, field, filters = {}) {
    return applyFilters(await readAll(name), filters).reduce((s, r) => s + (Number(r[field]) || 0), 0)
  },

  async groupByShared(name, field, options = {}) {
    const rows = applyFilters(await readAll(name), options.filters || {})
    const sums = {}
    for (const r of rows) {
      const key = String(r[field] ?? '')
      const v = options.agg === 'count' ? 1 : (Number(r[options.field]) || 0)
      sums[key] = (sums[key] || 0) + v
    }
    return Object.entries(sums).map(([key, value]) => ({ key, value }))
  },

  async groupBy(name, field, options = {}) {
    return this.groupByShared(name, field, options)
  },

  // ── Writes ──
  async insertShared(name, data, id, options) {
    const now = new Date().toISOString()
    const rec = { ...data, createdAt: data.createdAt || now, updatedAt: now }
    if (id) {
      await setDoc(ref(name, id), rec)
      return { id, ...rec }
    }
    const d = await addDoc(coll(name), rec)
    return { id: d.id, ...rec }
  },

  async insertManyShared(name, rows, options = {}) {
    const now = new Date().toISOString()
    const out = []
    for (let i = 0; i < rows.length; i += 450) {
      const batch = writeBatch(fbDb)
      const chunk = rows.slice(i, i + 450)
      for (const r of chunk) {
        const id = options.idField && r[options.idField] ? String(r[options.idField]) : newId()
        const data = { ...r }
        if (options.idField) delete data[options.idField]
        const rec = { ...data, createdAt: data.createdAt || now, updatedAt: now }
        batch.set(ref(name, id), rec)
        out.push({ id, ...rec })
      }
      await batch.commit()
    }
    return out
  },

  async updateShared(name, id, data) {
    await updateDoc(ref(name, id), { ...data, updatedAt: new Date().toISOString() })
    return true
  },

  async deleteShared(name, id) {
    await deleteDoc(ref(name, id))
    return true
  },

  async upsertShared(name, data, id, options) {
    if (!id) throw new Error('db.upsertShared() requires an id')
    const now = new Date().toISOString()
    await setDoc(ref(name, id), { ...data, updatedAt: now }, { merge: true })
    return { id, ...data }
  },

  // ── Live ──
  subscribeShared(name, cb) {
    const un = onSnapshot(coll(name), () => { try { cb() } catch (e) { console.error('[db] subscribe cb', e) } },
      (e) => console.error('[db] snapshot error', e))
    return { unsubscribe: un }
  },

  subscribe(name, cb) {
    return this.subscribeShared(name, cb)
  },
}
