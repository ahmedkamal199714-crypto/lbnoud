import { useMemo, useState } from 'react'
import { ChevronDown, RotateCcw, Loader2, History } from 'lucide-react'
import { useLiveShared } from '../lib/useLive'
import { fmt } from '../format'
import { ACTION_LABELS, COLLECTION_LABELS, TYPES, BEARERS, restoreFromAudit } from '../ledger'
import { useAccess } from '../hooks/useAccess'
import { ExportButtons, DateRange } from '../components/ui'
import { exportDoc } from '../exporter'

const FIELD_LABELS = {
  date: 'التاريخ', type: 'النوع', amount: 'المبلغ', ahmed: 'دخل أحمد', sameh: 'دخل سامح', rent: 'إيجار المحل',
  special: 'مبلغ خاص بسامح', bearer: 'يتحمله', shareAhmed: 'على أحمد', shareSameh: 'على سامح', notes: 'الوصف', note: 'البيان',
  ref: 'الرقم المرجعي', myProfit: 'دخل أحمد', partnerShare: 'دخل سامح', expenses: 'مبلغ خاص بسامح', total: 'الإجمالي', part: 'البند',
}
const HIDDEN = new Set(['month'])
const ACTION_TONE = {
  add: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  edit: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  delete: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  restore: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  import: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
  access: 'bg-white/10 text-white/70 border-white/20',
  backup: 'bg-white/10 text-white/70 border-white/20',
}

function show(k, v) {
  if (v === undefined || v === null || v === '') return '—'
  if (k === 'type') return TYPES[v]?.label || v
  if (k === 'bearer') return BEARERS[v] || v
  if (typeof v === 'number') return fmt(v)
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}
function whenText(iso) {
  const d = new Date(iso)
  if (isNaN(d)) return iso || ''
  return d.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short', numberingSystem: 'latn' })
}
function changes(log) {
  const b = log.before || {}
  const a = log.after || {}
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !HIDDEN.has(k))
  return keys
    .filter((k) => log.action !== 'edit' || JSON.stringify(b[k]) !== JSON.stringify(a[k]))
    .map((k) => ({ k, label: FIELD_LABELS[k] || k, before: show(k, b[k]), after: show(k, a[k]) }))
}

export default function Audit() {
  const { canEdit } = useAccess()
  const [action, setAction] = useState('all')
  const [coll, setColl] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const filters = useMemo(() => {
    const f = {}
    if (action !== 'all') f.action = action
    if (coll !== 'all') f.collection = coll
    const d = {}
    if (from) d.gte = from
    if (to) d.lte = to
    if (Object.keys(d).length) f.date = d
    return f
  }, [action, coll, from, to])
  const { data: logs, loading, error } = useLiveShared('audit_log', { filters, order: '-createdAt', limit: 500 })
  const { data: restores } = useLiveShared('audit_log', { filters: { action: 'restore' }, limit: 1000 })
  const [open, setOpen] = useState(null)
  const [restoring, setRestoring] = useState(null)
  const [restoreMsg, setRestoreMsg] = useState({})
  const [done, setDone] = useState(() => new Set())

  const restoredIds = useMemo(() => new Set(restores.map((r) => r.recordId)), [restores])

  async function restore(log, newId = false) {
    setRestoring(log.id)
    setRestoreMsg((m) => ({ ...m, [log.id]: '' }))
    try {
      await restoreFromAudit(log, { newId })
      setDone((s) => new Set(s).add(log.id))
      setRestoreMsg((m) => ({ ...m, [log.id]: newId ? 'اترجعت بمعرّف جديد' : 'اترجعت بنفس المعرّف' }))
    } catch (e) {
      setRestoreMsg((m) => ({ ...m, [log.id]: 'fail:' + (e?.message || 'خطأ') }))
    } finally {
      setRestoring(null)
    }
  }

  async function runExport(kind) {
    await exportDoc(kind, {
      title: 'سجل التدقيق',
      filename: 'سجل-التدقيق',
      sheets: [{
        name: 'سجل التدقيق',
        columns: [
          { header: 'الوقت', key: 'when' }, { header: 'المستخدم', key: 'by' }, { header: 'العملية', key: 'action' },
          { header: 'القائمة', key: 'coll' }, { header: 'التفاصيل', key: 'summary' }, { header: 'التغييرات', key: 'changes' },
        ],
        rows: logs.map((l) => ({
          when: whenText(l.at || l.createdAt), by: l.byName + (l.byEmail && l.byEmail !== l.byName ? ` (${l.byEmail})` : ''),
          action: ACTION_LABELS[l.action] || l.action, coll: COLLECTION_LABELS[l.collection] || l.collection || '',
          summary: l.summary || '',
          changes: l.action === 'edit' ? changes(l).map((c) => `${c.label}: ${c.before} ← ${c.after}`).join(' | ') : '',
        })),
      }],
    })
  }

  const chip = (on) => `shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition ${on ? 'bg-white text-emerald-950 border-white' : 'bg-white/5 border-white/10 text-white/60'}`

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-4">
        <div>
          <h1 className="font-display font-black text-2xl">سجل التدقيق</h1>
          <p className="text-white/45 text-sm mt-1">مين أضاف أو عدّل أو حذف، وإمتى. السجل ده التطبيق بيكتبه وقت كل عملية.</p>
        </div>

        <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <button onClick={() => setAction('all')} className={chip(action === 'all')}>كل العمليات</button>
            {['add', 'edit', 'delete', 'restore', 'import', 'access', 'backup'].map((a) => (
              <button key={a} onClick={() => setAction(a)} className={chip(action === a)}>{ACTION_LABELS[a]}</button>
            ))}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <button onClick={() => setColl('all')} className={chip(coll === 'all')}>كل القوائم</button>
            {['movements', 'entries', 'expenses', 'capital'].map((c) => (
              <button key={c} onClick={() => setColl(c)} className={chip(coll === c)}>{COLLECTION_LABELS[c]}</button>
            ))}
          </div>
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        </section>

        <ExportButtons run={runExport} disabled={loading || logs.length === 0} />

        {error ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-center text-rose-200 text-sm">ماقدرناش نحمّل سجل التدقيق</div>
        ) : loading && logs.length === 0 ? (
          <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-16 rounded-2xl bg-white/5 animate-pulse" />)}</div>
        ) : logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-white/40 text-sm">
            <History className="w-8 h-8 mx-auto mb-2 text-white/25" />
            لسه مفيش عمليات متسجلة
          </div>
        ) : (
          <div className="space-y-2">
            {logs.map((l) => {
              const isOpen = open === l.id
              const ch = changes(l)
              const msg = restoreMsg[l.id] || ''
              const wasRestored = done.has(l.id) || restoredIds.has(l.recordId)
              return (
                <div key={l.id} className="rounded-2xl bg-white/5 border border-white/10">
                  <button onClick={() => setOpen(isOpen ? null : l.id)} className="w-full text-right px-4 py-3 flex items-start gap-3">
                    <span className={`shrink-0 mt-0.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${ACTION_TONE[l.action] || ACTION_TONE.access}`}>
                      {ACTION_LABELS[l.action] || l.action}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-white/85 truncate">{l.summary || COLLECTION_LABELS[l.collection]}</span>
                      <span className="block text-[11px] text-white/40 mt-0.5">
                        {l.byName} · {whenText(l.at || l.createdAt)}{l.collection && COLLECTION_LABELS[l.collection] ? ` · ${COLLECTION_LABELS[l.collection]}` : ''}
                      </span>
                    </span>
                    {ch.length > 0 && <ChevronDown className={`w-4 h-4 text-white/40 shrink-0 mt-1 transition ${isOpen ? 'rotate-180' : ''}`} />}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3">
                      {ch.length > 0 && (
                        <div className="rounded-xl bg-black/20 border border-white/5 divide-y divide-white/5">
                          {ch.map((c) => (
                            <div key={c.k} className="grid grid-cols-[6rem_1fr] gap-2 px-3 py-2 text-xs">
                              <span className="font-bold text-white/50">{c.label}</span>
                              <span className="text-white/80 break-words">
                                {l.action === 'edit' ? <><span className="text-rose-300/80 line-through">{c.before}</span> ← <span className="text-emerald-300">{c.after}</span></> : l.action === 'delete' ? c.before : c.after}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {l.action === 'delete' && l.before && canEdit && (
                        wasRestored ? (
                          <p className="text-xs font-bold text-amber-300">{msg && !msg.startsWith('fail:') ? msg : 'السجل ده اترجع'}</p>
                        ) : (
                          <div className="space-y-2">
                            <button
                              onClick={() => restore(l)}
                              disabled={restoring === l.id}
                              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 text-amber-950 font-bold text-sm active:scale-[0.98] transition disabled:opacity-60"
                            >
                              {restoring === l.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                              استعادة بنفس المعرّف
                            </button>
                            {msg.startsWith('fail:') && (
                              <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3">
                                <p className="text-rose-200 text-xs font-bold mb-2">ماقدرناش نرجّعه بنفس المعرّف ({msg.slice(5)}).</p>
                                <button onClick={() => restore(l, true)} className="px-3 py-2 rounded-lg bg-white/10 text-white text-xs font-bold">
                                  استعادة بمعرّف جديد (نفس البيانات)
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
