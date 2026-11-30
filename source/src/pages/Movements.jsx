import { useMemo, useState } from 'react'
import { Search, Upload, Plus, X } from 'lucide-react'
import { fmt, dayLabel, CURRENCY } from '../format'
import { TYPES, TYPE_KEYS, r2 } from '../ledger'
import { useRows, rangeFilter } from '../hooks/useLedger'
import { useAccess } from '../hooks/useAccess'
import MovementCard from '../components/MovementCard'
import MovementDialogs from '../components/MovementDialogs'
import ImportExcel from '../components/ImportExcel'
import { ExportButtons, DateRange } from '../components/ui'
import { exportDoc, MOVEMENT_COLUMNS, movementExportRow } from '../exporter'

export default function Movements() {
  const { canEdit } = useAccess()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [type, setType] = useState('all')
  const [query, setQuery] = useState('')
  const { rows, loading, error } = useRows(rangeFilter(from, to))
  const [adding, setAdding] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [importing, setImporting] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim()
    return rows
      .filter((r) => type === 'all' || r.type === type)
      .filter((r) => !q || (r.notes || '').includes(q) || (r.ref || '').includes(q) || (r.date || '').includes(q) || String(r.amount).includes(q))
  }, [rows, type, query])

  const byType = useMemo(() => {
    const acc = {}
    for (const k of TYPE_KEYS) acc[k] = 0
    for (const r of filtered) acc[r.type] = r2((acc[r.type] || 0) + r.amount)
    return acc
  }, [filtered])

  const groups = useMemo(() => {
    const map = new Map()
    for (const r of [...filtered].reverse()) {
      if (!map.has(r.date)) map.set(r.date, [])
      map.get(r.date).push(r)
    }
    return [...map.entries()]
  }, [filtered])

  const periodText = from || to ? `${from || 'البداية'} ← ${to || 'اليوم'}` : 'كل الفترات'

  async function runExport(kind) {
    await exportDoc(kind, {
      title: `كشف الحركات — ${periodText}${type !== 'all' ? ' — ' + TYPES[type].label : ''}`,
      filename: 'الحركات',
      summary: TYPE_KEYS.filter((k) => type === 'all' || k === type).map((k) => ({ label: 'إجمالي ' + TYPES[k].label, value: byType[k] })),
      sheets: [{ name: 'الحركات', columns: MOVEMENT_COLUMNS, rows: filtered.map(movementExportRow) }],
    })
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h1 className="font-display font-black text-2xl">الحركات</h1>
          {canEdit && (
            <div className="flex gap-2">
              <button
                onClick={() => setImporting(true)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 font-bold text-sm text-white/75 hover:bg-white/10 hover:text-white active:scale-[0.98] transition"
              >
                <Upload className="w-4 h-4" /><span className="hidden sm:inline">استرداد من Excel</span>
              </button>
              <button
                onClick={() => setAdding({ type: 'transfer' })}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-primary text-emerald-950 font-bold text-sm active:scale-[0.98] transition"
              >
                <Plus className="w-4 h-4" />حركة جديدة
              </button>
            </div>
          )}
        </div>

        <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-4 mb-4 space-y-3">
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
          {(from || to) && (
            <button onClick={() => { setFrom(''); setTo('') }} className="text-xs font-bold text-white/50 hover:text-white flex items-center gap-1">
              <X className="w-3 h-3" />إلغاء فلتر التاريخ
            </button>
          )}
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <button onClick={() => setType('all')} className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition ${type === 'all' ? 'bg-white text-emerald-950 border-white' : 'bg-white/5 border-white/10 text-white/60'}`}>الكل</button>
            {TYPE_KEYS.map((k) => (
              <button key={k} onClick={() => setType(k)} className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition ${type === k ? TYPES[k].chip : 'bg-white/5 border-white/10 text-white/60'}`}>
                {TYPES[k].label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-white/35 absolute right-4 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث في الوصف أو الرقم المرجعي أو المبلغ…"
              className="w-full bg-white/5 border border-white/10 rounded-xl pr-11 pl-4 py-3 text-white text-sm outline-none focus:border-primary/60 transition"
            />
          </div>
        </section>

        <section className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4">
          {TYPE_KEYS.filter((k) => type === 'all' || k === type).map((k) => (
            <div key={k} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
              <p className="text-[11px] font-bold text-white/45 flex items-center gap-1.5"><span className={`w-1.5 h-1.5 rounded-full ${TYPES[k].dot}`} />{TYPES[k].label}</p>
              <p className={`font-display font-black ${TYPES[k].color}`}>{fmt(byType[k])}</p>
            </div>
          ))}
        </section>

        <div className="mb-5">
          <ExportButtons run={runExport} disabled={loading || filtered.length === 0} />
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-center text-rose-200 text-sm">ماقدرناش نحمّل الحركات، جرّب تفتح الصفحة تاني</div>
        ) : loading && rows.length === 0 ? (
          <div className="space-y-3">{[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-2xl bg-white/5 animate-pulse" />)}</div>
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-white/40 text-sm">
            {query || type !== 'all' || from || to ? 'مفيش حركات بالفلتر ده' : 'لسه مفيش حركات متسجلة'}
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map(([date, items]) => {
              const inflow = items.filter((r) => r.type === 'transfer').reduce((s, r) => s + r.amount, 0)
              const outflow = items.filter((r) => r.type !== 'transfer').reduce((s, r) => s + r.amount, 0)
              return (
                <section key={date}>
                  <div className="flex items-center justify-between mb-2 px-1">
                    <h2 className="font-bold text-white/70 text-sm">{dayLabel(date)} <span className="text-white/30 text-xs">({date})</span></h2>
                    <span className="text-xs font-bold">
                      {inflow > 0 && <span className="text-primary">+{fmt(inflow)}</span>}
                      {outflow > 0 && <span className="text-rose-300 mr-2">−{fmt(outflow)}</span>}
                      <span className="text-white/30 mr-1">{CURRENCY}</span>
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((r) => (
                      <MovementCard key={r.source + r.id} row={r} canEdit={canEdit} onEdit={setEditing} onDelete={setDeleting} />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </div>

      <MovementDialogs
        adding={adding} setAdding={setAdding}
        editing={editing} setEditing={setEditing}
        deleting={deleting} setDeleting={setDeleting}
      />
      {importing && <ImportExcel onClose={() => setImporting(false)} />}
    </div>
  )
}
