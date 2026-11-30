import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { fmt, todayStr, CURRENCY } from '../format'
import { TYPES, TYPE_KEYS, DIST, BEARERS, r2 } from '../ledger'

export function MoneyInput({ value, onChange, placeholder = '0' }) {
  return (
    <div className="relative">
      <input
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 pl-14 py-3 text-lg text-white font-bold outline-none focus:border-primary/60 transition"
      />
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/35 text-sm">{CURRENCY}</span>
    </div>
  )
}

const okNum = (v) => v === '' || /^\d*\.?\d*$/.test(v)
const str = (v) => (v ? String(v) : '')

// initial: a normalized row (edit) or { type } (new). lockType: legacy rows can't change type.
export default function MovementForm({ initial, lockType = false, submitLabel = 'حفظ الحركة', onSubmit, onCancel }) {
  const [type, setType] = useState(initial?.type || 'transfer')
  const [date, setDate] = useState(initial?.date || todayStr())
  const [amount, setAmount] = useState(str(initial?.amount))
  const [dist, setDist] = useState(() => {
    const d = {}
    for (const x of DIST) d[x.key] = str(initial?.[x.key])
    return d
  })
  const [bearer, setBearer] = useState(initial?.bearer || 'ahmed')
  const [notes, setNotes] = useState(initial?.notes || '')
  const [ref, setRef] = useState(initial?.ref || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const amt = r2(parseFloat(amount) || 0)
  const distSum = r2(DIST.reduce((s, x) => s + (parseFloat(dist[x.key]) || 0), 0))
  const diff = r2(amt - distSum)
  const isTransfer = type === 'transfer'
  const isExpense = type === 'expense'
  const transferOk = !isTransfer || (amt > 0 && diff === 0)
  const expenseOk = !isExpense || notes.trim().length > 0
  const canSave = amt > 0 && transferOk && expenseOk && !busy

  async function submit() {
    setError('')
    if (amt <= 0) { setError('اكتب المبلغ'); return }
    if (isTransfer && diff !== 0) { setError(`مجموع التوزيع لا يساوي مبلغ التحويل — الفرق ${fmt(Math.abs(diff))} ${CURRENCY}`); return }
    if (isExpense && !notes.trim()) { setError('اكتب وصف المصروف'); return }
    setBusy(true)
    try {
      const data = { type, date, amount: amt, notes: notes.trim(), ref: ref.trim() }
      if (isTransfer) for (const x of DIST) data[x.key] = r2(parseFloat(dist[x.key]) || 0)
      if (isExpense) data.bearer = bearer
      await onSubmit(data)
    } catch (e) {
      setError('حصل خطأ أثناء الحفظ: ' + (e?.message || 'حاول مرة تانية'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {!lockType ? (
        <div>
          <label className="block text-sm font-bold text-white/60 mb-1.5">نوع الحركة</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TYPE_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => { setType(k); setError('') }}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-bold transition min-h-[44px] text-right ${
                  type === k ? TYPES[k].chip : 'bg-white/5 border-white/10 text-white/55 hover:bg-white/10'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${TYPES[k].dot} shrink-0`} />
                {TYPES[k].label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm font-bold ${TYPES[type].chip}`}>
          <span className={`w-2 h-2 rounded-full ${TYPES[type].dot}`} />{TYPES[type].label}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-bold text-white/60 mb-1.5">التاريخ</label>
          <input
            type="date"
            value={date}
            max={todayStr()}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-primary/60 transition"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-white/60 mb-1.5">{isTransfer ? 'مبلغ التحويل' : 'المبلغ'}</label>
          <MoneyInput value={amount} onChange={(v) => okNum(v) && setAmount(v)} />
        </div>
      </div>

      {isTransfer && (
        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3 space-y-3">
          <p className="text-sm font-bold text-white/70">توزيع التحويل</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DIST.map((x) => (
              <div key={x.key}>
                <label className="text-sm font-bold text-white/70 mb-1.5 flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${x.dot}`} />{x.label}
                </label>
                <MoneyInput value={dist[x.key]} onChange={(v) => okNum(v) && setDist((d) => ({ ...d, [x.key]: v }))} />
              </div>
            ))}
          </div>
          <div className={`rounded-xl px-4 py-3 border ${diff === 0 && amt > 0 ? 'bg-emerald-500/10 border-emerald-400/30' : 'bg-rose-500/10 border-rose-400/40'}`}>
            <div className="flex items-center justify-between text-sm font-bold text-white/70">
              <span>مبلغ التحويل</span><span>{fmt(amt)}</span>
            </div>
            <div className="flex items-center justify-between text-sm font-bold text-white/70 mt-1">
              <span>مجموع التوزيع</span><span>{fmt(distSum)}</span>
            </div>
            <div className={`flex items-center justify-between font-display font-black mt-2 pt-2 border-t border-white/10 ${diff === 0 && amt > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              <span className="flex items-center gap-1.5">
                {diff === 0 && amt > 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                {diff === 0 && amt > 0 ? 'التوزيع مطابق' : diff > 0 ? 'باقي غير موزّع' : 'التوزيع أكبر من التحويل'}
              </span>
              <span>{fmt(Math.abs(diff))} {CURRENCY}</span>
            </div>
          </div>
        </div>
      )}

      {isExpense && (
        <div>
          <label className="block text-sm font-bold text-white/60 mb-1.5">مين يتحمل المصروف</label>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(BEARERS).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setBearer(k)}
                className={`px-2 py-3 rounded-xl border text-sm font-bold transition min-h-[44px] ${
                  bearer === k ? 'bg-rose-500/15 border-rose-400/60 text-white' : 'bg-white/5 border-white/10 text-white/55 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {bearer === 'half' && amt > 0 && (
            <p className="text-xs font-bold text-white/45 mt-2">على أحمد {fmt(r2(amt / 2))} وعلى سامح {fmt(r2(amt - r2(amt / 2)))}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-bold text-white/60 mb-1.5">{isExpense ? 'وصف المصروف' : 'الوصف / الملاحظات'}</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isExpense ? 'مثال: كهربا، صيانة…' : 'اختياري'}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-primary/60 transition"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-white/60 mb-1.5">الرقم المرجعي</label>
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="اختياري"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-primary/60 transition"
          />
        </div>
      </div>

      {error && <p className="text-rose-400 text-sm font-bold">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={submit}
          disabled={!canSave}
          className="flex-1 py-3.5 rounded-xl bg-primary text-emerald-950 font-display font-extrabold text-lg active:scale-[0.98] transition disabled:opacity-40"
        >
          {busy ? 'جارٍ الحفظ…' : submitLabel}
        </button>
        {onCancel && (
          <button
            onClick={onCancel}
            disabled={busy}
            className="px-6 py-3.5 rounded-xl bg-white/5 border border-white/10 font-bold text-white/70 active:scale-[0.98] transition"
          >
            إلغاء
          </button>
        )}
      </div>
    </div>
  )
}
