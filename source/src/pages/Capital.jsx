import { useState, useMemo, useEffect } from 'react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { insertRecord, updateRecord, deleteRecord } from '../ledger'
import { useAccess } from '../hooks/useAccess'
import { Plus, Check, Pencil, Trash2, Download, FileText, Loader2, Landmark } from 'lucide-react'
import CapitalForm from '../components/CapitalForm'
import { docs } from '../lib/docs'
import { download } from '../lib/download'
import { fmt, dayLabel, currentMonth, monthLabel, num, CURRENCY } from '../format'

const EXPORT_COLUMNS = [
  { header: 'التاريخ', key: 'date' },
  { header: 'المبلغ', key: 'amount' },
  { header: 'البيان', key: 'note' },
]

export default function Capital() {
  const month = currentMonth()
  const { canEdit } = useAccess()
  const { data: items, loading } = useLiveShared('capital', { order: '-date', limit: 1000 })
  const [adding, setAdding] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [hidden, setHidden] = useState(() => new Set())
  const [exporting, setExporting] = useState(false)
  const [monthTotal, setMonthTotal] = useState(0)
  const [grandTotal, setGrandTotal] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([db.sumShared('capital', 'amount', { month }), db.sumShared('capital', 'amount')])
      .then(([m, g]) => {
        if (!alive) return
        setMonthTotal(Number(m) || 0)
        setGrandTotal(Number(g) || 0)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [month, items])

  const visible = useMemo(() => items.filter((e) => !hidden.has(e.id)), [items, hidden])

  const groups = useMemo(() => {
    const map = new Map()
    for (const e of visible) {
      if (!map.has(e.date)) map.set(e.date, [])
      map.get(e.date).push(e)
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))
  }, [visible])

  async function addItem(row) {
    await insertRecord('capital', { ...row, month: row.date.slice(0, 7) }, `رأس مال ${fmt(row.amount)} — ${row.date}`)
    setAdding(false)
    setJustSaved(true)
    setTimeout(() => setJustSaved(false), 2000)
  }

  async function saveEdit(row) {
    await updateRecord('capital', editing.id, editing, { ...row, month: row.date.slice(0, 7) }, `رأس مال ${fmt(row.amount)} — ${row.date}`)
    setEditing(null)
  }

  async function confirmDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    setDeleteError('')
    try {
      await deleteRecord('capital', deleting.id, deleting, `رأس مال ${fmt(deleting.amount)} — ${deleting.date}`)
      setHidden((s) => new Set(s).add(deleting.id))
      setDeleting(null)
    } catch (e) {
      setDeleteError('ماقدرناش نحذف السجل: ' + (e?.message || 'خطأ غير معروف'))
    } finally {
      setDeleteBusy(false)
    }
  }

  const exportRows = () => visible.map((e) => ({ date: e.date, amount: num(e.amount), note: e.note || '' }))

  async function exportExcel() {
    setExporting(true)
    try {
      const file = await docs.xlsx({ sheets: [{ name: 'رأس المال', columns: EXPORT_COLUMNS, rows: exportRows() }] })
      await download.saveFile(file, 'قائمة-رأس-المال.xlsx')
    } catch (e) {
      alert('حصل خطأ أثناء التصدير، حاول مرة تانية')
    } finally {
      setExporting(false)
    }
  }

  async function exportPdf() {
    setExporting(true)
    try {
      const file = await docs.pdf({
        title: 'قائمة رأس المال',
        dir: 'rtl',
        pages: [{ sections: [
          { type: 'heading', text: 'قائمة رأس المال' },
          { type: 'table', columns: EXPORT_COLUMNS, rows: exportRows() },
        ] }],
      })
      await download.saveFile(file, 'قائمة-رأس-المال.pdf')
    } catch (e) {
      alert('حصل خطأ أثناء التصدير، حاول مرة تانية')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-5">
        <h1 className="font-display font-black text-2xl">قائمة رأس المال</h1>

        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-900/50 via-[rgb(24_20_12)] to-[rgb(10_17_14)] border border-amber-400/25 p-6">
          <p className="text-white/50 text-sm font-bold mb-2">إجمالي رأس المال منذ البداية</p>
          <p className="font-display font-black text-4xl text-amber-300 leading-none">
            {fmt(grandTotal)} <span className="text-lg text-amber-300/70">{CURRENCY}</span>
          </p>
          <p className="text-sm font-bold text-white/50 mt-4">
            {monthLabel(month)}: <span className="text-amber-200">{fmt(monthTotal)}</span>
          </p>
          <p className="text-[11px] font-bold text-white/35 mt-2">منفصل عن الدخل والمصروفات — لا يدخل في الصافي</p>
        </section>

        {canEdit && <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-5">
          {adding ? (
            <CapitalForm onSubmit={addItem} onCancel={() => setAdding(false)} />
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="w-full py-4 rounded-2xl bg-amber-400 text-amber-950 font-display font-extrabold text-lg shadow-lg shadow-amber-400/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
            >
              {justSaved ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
              {justSaved ? 'تم الحفظ ✓' : 'إضافة رأس مال'}
            </button>
          )}
        </section>}

        <div className="flex gap-2">
          <button onClick={exportExcel} disabled={exporting} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-white/5 border border-white/10 font-bold text-sm text-white/80 hover:bg-white/10 hover:text-white active:scale-[0.98] transition disabled:opacity-50">
            <Download className="w-4 h-4" />
            {exporting ? 'جارٍ التصدير…' : 'تصدير Excel'}
          </button>
          <button onClick={exportPdf} disabled={exporting} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-white/5 border border-white/10 font-bold text-sm text-white/80 hover:bg-white/10 hover:text-white active:scale-[0.98] transition disabled:opacity-50">
            <FileText className="w-4 h-4" />
            {exporting ? 'جارٍ التصدير…' : 'تصدير PDF'}
          </button>
        </div>

        {loading ? (
          <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-16 rounded-2xl bg-white/5 animate-pulse" />)}</div>
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-white/40 text-sm">
            <Landmark className="w-8 h-8 mx-auto mb-2 text-white/25" />
            لسه مفيش رأس مال متسجل
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map(([date, rows]) => (
              <section key={date}>
                <div className="flex items-center justify-between mb-2 px-1">
                  <h2 className="font-bold text-white/70 text-sm">{dayLabel(date)} <span className="text-white/30 text-xs">({date})</span></h2>
                  <span className="font-display font-black text-amber-300">
                    {fmt(rows.reduce((s, e) => s + num(e.amount), 0))} <span className="text-xs">{CURRENCY}</span>
                  </span>
                </div>
                <div className="space-y-2">
                  {rows.map((e) => (
                    <div key={e.id} className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3 flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white/55 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />رأس المال
                        </p>
                        {e.note && <p className="text-sm text-white/80 truncate mt-0.5">{e.note}</p>}
                      </div>
                      <p className="font-display font-black text-lg text-amber-300 shrink-0">{fmt(e.amount)}</p>
                      {canEdit && <div className="flex shrink-0">
                        <button onClick={() => setEditing(e)} className="w-10 h-10 flex items-center justify-center rounded-xl text-white/45 hover:text-amber-300 hover:bg-white/5 transition" aria-label="تعديل">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => { setDeleteError(''); setDeleting(e) }} className="w-10 h-10 flex items-center justify-center rounded-xl text-white/45 hover:text-rose-400 hover:bg-rose-500/10 transition" aria-label="حذف">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {deleting && (
        <div className="fixed inset-0 bg-black/60 z-30 flex items-end md:items-center justify-center" onClick={() => !deleteBusy && setDeleting(null)}>
          <div className="w-full max-w-sm bg-[rgb(16_26_21)] border border-white/10 rounded-t-3xl md:rounded-3xl p-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] md:pb-6" onClick={(ev) => ev.stopPropagation()}>
            <div className="w-12 h-12 rounded-full bg-rose-500/15 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-rose-400" />
            </div>
            <h3 className="font-display font-extrabold text-lg mb-1">حذف السجل؟</h3>
            <p className="text-white/55 text-sm mb-5">
              رأس مال {fmt(deleting.amount)} {CURRENCY} — {deleting.date}{deleting.note ? ` — ${deleting.note}` : ''}
            </p>
            <p className="text-white/40 text-xs -mt-3 mb-5">الحذف بيتسجل في سجل التدقيق، وتقدر ترجّعه من هناك.</p>
            {deleteError && <p className="text-rose-400 text-sm font-bold mb-3">{deleteError}</p>}
            <div className="flex gap-3">
              <button onClick={confirmDelete} disabled={deleteBusy} className="flex-1 py-3.5 rounded-xl bg-rose-500 text-white font-display font-extrabold active:scale-[0.98] transition disabled:opacity-60 flex items-center justify-center gap-2">
                {deleteBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {deleteBusy ? 'جارٍ الحذف…' : 'نعم، احذف'}
              </button>
              <button onClick={() => setDeleting(null)} disabled={deleteBusy} className="px-6 py-3.5 rounded-xl bg-white/5 border border-white/10 font-bold text-white/70 active:scale-[0.98] transition">
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/60 z-30 flex items-end md:items-center justify-center" style={{ height: 'var(--visual-height, 100dvh)' }} onClick={() => setEditing(null)}>
          <div className="w-full max-w-lg bg-[rgb(16_26_21)] border border-white/10 rounded-t-3xl md:rounded-3xl p-6 overflow-y-auto" style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 2rem)' }} onClick={(ev) => ev.stopPropagation()}>
            <h3 className="font-display font-extrabold text-lg mb-4">تعديل رأس المال</h3>
            <CapitalForm initial={editing} submitLabel="حفظ التعديل" onSubmit={saveEdit} onCancel={() => setEditing(null)} />
          </div>
        </div>
      )}
    </div>
  )
}
