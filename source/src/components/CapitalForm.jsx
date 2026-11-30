import { useState } from 'react'
import { todayStr } from '../format'
import { MoneyInput } from './MovementForm'

export default function CapitalForm({ initial, submitLabel = 'حفظ رأس المال', onSubmit, onCancel }) {
  const [date, setDate] = useState(initial?.date || todayStr())
  const [amount, setAmount] = useState(initial?.amount ? String(initial.amount) : '')
  const [note, setNote] = useState(initial?.note || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setError('')
    const a = parseFloat(amount) || 0
    if (a <= 0) { setError('اكتب مبلغ رأس المال'); return }
    setBusy(true)
    try {
      await onSubmit({ date, amount: a, note: note.trim() })
    } catch (e) {
      setError('حصل خطأ أثناء الحفظ، حاول مرة تانية')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-bold text-white/60 mb-1.5">التاريخ</label>
        <input
          type="date"
          value={date}
          max={todayStr()}
          onChange={(e) => setDate(e.target.value)}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-amber-400/60 transition"
        />
      </div>

      <div>
        <label className="block text-sm font-bold text-white/60 mb-1.5">المبلغ</label>
        <MoneyInput value={amount} onChange={(v) => { if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v) }} />
      </div>

      <div>
        <label className="block text-sm font-bold text-white/60 mb-1.5">البيان / الملاحظة</label>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="مثال: إضافة من احمد… (اختياري)"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-amber-400/60 transition"
        />
      </div>

      {error && <p className="text-rose-400 text-sm font-bold">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={submit}
          disabled={busy}
          className="flex-1 py-3.5 rounded-xl bg-amber-400 text-amber-950 font-display font-extrabold text-lg active:scale-[0.98] transition disabled:opacity-60"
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
