import { useState } from 'react'
import { Download, FileText, Trash2, Loader2 } from 'lucide-react'

export function Sheet({ title, onClose, children, wide = false }) {
  return (
    <div
      className="fixed inset-0 bg-black/60 z-30 flex items-end md:items-center justify-center"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      onClick={onClose}
    >
      <div
        className={`w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} bg-[rgb(16_26_21)] border border-white/10 rounded-t-3xl md:rounded-3xl p-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] md:pb-6 overflow-y-auto`}
        style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 2rem)' }}
        onClick={(ev) => ev.stopPropagation()}
      >
        {title && <h3 className="font-display font-extrabold text-lg mb-4">{title}</h3>}
        {children}
      </div>
    </div>
  )
}

// Excel + PDF buttons. run(kind) does the work; errors show inline.
export function ExportButtons({ run, disabled = false }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  async function go(kind) {
    setBusy(kind)
    setErr('')
    try {
      await run(kind)
    } catch (e) {
      setErr('حصل خطأ أثناء التصدير، حاول مرة تانية')
    } finally {
      setBusy('')
    }
  }
  const cls = 'flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-white/5 border border-white/10 font-bold text-sm text-white/80 hover:bg-white/10 hover:text-white active:scale-[0.98] transition disabled:opacity-50'
  return (
    <div>
      <div className="flex gap-2">
        <button onClick={() => go('xlsx')} disabled={!!busy || disabled} className={cls}>
          {busy === 'xlsx' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          تصدير Excel
        </button>
        <button onClick={() => go('pdf')} disabled={!!busy || disabled} className={cls}>
          {busy === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
          تصدير PDF
        </button>
      </div>
      {err && <p className="text-rose-400 text-xs font-bold mt-2">{err}</p>}
    </div>
  )
}

export function ConfirmDelete({ title = 'حذف الحركة؟', lines = [], onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function go() {
    setBusy(true)
    setErr('')
    try {
      await onConfirm()
      onClose()
    } catch (e) {
      setErr('ماقدرناش نحذف: ' + (e?.message || 'خطأ غير معروف'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 bg-black/60 z-30 flex items-end md:items-center justify-center" onClick={() => !busy && onClose()}>
      <div
        className="w-full max-w-sm bg-[rgb(16_26_21)] border border-white/10 rounded-t-3xl md:rounded-3xl p-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] md:pb-6"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="w-12 h-12 rounded-full bg-rose-500/15 flex items-center justify-center mb-4">
          <Trash2 className="w-6 h-6 text-rose-400" />
        </div>
        <h3 className="font-display font-extrabold text-lg mb-2">{title}</h3>
        <div className="rounded-xl bg-white/5 border border-white/10 p-3 mb-3 space-y-1">
          {lines.filter(Boolean).map((l, i) => (
            <p key={i} className="text-white/70 text-sm">{l}</p>
          ))}
        </div>
        <p className="text-white/40 text-xs mb-5">الحذف بيتسجل في سجل التدقيق، وتقدر ترجّع الحركة من هناك.</p>
        {err && <p className="text-rose-400 text-sm font-bold mb-3">{err}</p>}
        <div className="flex gap-3">
          <button
            onClick={go}
            disabled={busy}
            className="flex-1 py-3.5 rounded-xl bg-rose-500 text-white font-display font-extrabold active:scale-[0.98] transition disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {busy ? 'جارٍ الحذف…' : 'نعم، احذف'}
          </button>
          <button onClick={onClose} disabled={busy} className="px-6 py-3.5 rounded-xl bg-white/5 border border-white/10 font-bold text-white/70 active:scale-[0.98] transition">
            إلغاء
          </button>
        </div>
      </div>
    </div>
  )
}

export function DateRange({ from, to, onFrom, onTo }) {
  const cls = 'w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-primary/60 transition'
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="block">
        <span className="block text-[11px] font-bold text-white/45 mb-1">من تاريخ</span>
        <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className={cls} />
      </label>
      <label className="block">
        <span className="block text-[11px] font-bold text-white/45 mb-1">إلى تاريخ</span>
        <input type="date" value={to} onChange={(e) => onTo(e.target.value)} className={cls} />
      </label>
    </div>
  )
}
