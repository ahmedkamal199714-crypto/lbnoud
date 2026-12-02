// Full backup file builder, shared by the Admin button and the weekly auto backup.
import { db } from './db'
import { docs } from './docs'
import { download } from './download'
import { audit, COLLECTION_LABELS } from '../ledger'
import { todayStr } from '../format'

export const BACKUP_COLLS = ['movements', 'entries', 'expenses', 'capital', 'audit_log']
const LAST_KEY = 'lbnoud_last_backup'
const OFF_KEY = 'lbnoud_auto_backup_off'

export async function buildBackup() {
  const sheets = []
  const checks = []
  for (const c of BACKUP_COLLS) {
    const [rows, count] = await Promise.all([db.selectAllShared(c), db.countShared(c)])
    checks.push({ c, rows: rows.length, count: Number(count) || 0 })
    sheets.push({
      name: c,
      columns: [
        { header: 'id', key: 'id' }, { header: 'date', key: 'date' }, { header: 'amount', key: 'amount' },
        { header: 'type', key: 'type' }, { header: 'json', key: 'json' },
      ],
      rows: rows.map((r) => {
        const data = {}
        for (const [k, v] of Object.entries(r)) if (k !== 'id' && k !== 'createdAt' && k !== 'updatedAt' && !k.startsWith('_')) data[k] = v
        return { id: r.id, date: r.date || '', amount: r.amount ?? r.total ?? '', type: r.type || r.part || r.action || '', json: JSON.stringify(data) }
      }),
    })
  }
  const file = await docs.xlsx({ sheets })
  return { file, checks }
}

export function lastBackupAt() { return Number(localStorage.getItem(LAST_KEY) || 0) }
export function autoBackupOn() { return localStorage.getItem(OFF_KEY) !== '1' }
export function setAutoBackup(on) { if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, '1') }
export function markBackupNow() { localStorage.setItem(LAST_KEY, String(Date.now())) }

// Weekly: runs when the owner opens the app on this device and 7+ days passed since the last backup here.
// The first run only starts the clock (no surprise download).
let started = false
export async function maybeAutoBackup() {
  if (started || !autoBackupOn()) return
  started = true
  const last = lastBackupAt()
  if (!last) { markBackupNow(); return }
  if (Date.now() - last < 7 * 864e5) return
  try {
    const { file, checks } = await buildBackup()
    if (!checks.every((x) => x.rows === x.count)) return // incomplete read: don't mark as backed up
    await download.saveFile(file, `نسخة-تلقائية-لبنود-${todayStr()}.xlsx`)
    markBackupNow()
    await audit('backup', '', '', null, null, `نسخة احتياطية أسبوعية تلقائية: ${checks.map((x) => `${COLLECTION_LABELS[x.c]} ${x.rows}`).join('، ')}`)
  } catch (e) {
    console.error('[auto-backup] failed', e)
  }
}
