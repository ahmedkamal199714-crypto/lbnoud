import { Pencil, Trash2, Hash } from 'lucide-react'
import { fmt } from '../format'
import { TYPES, DIST, BEARERS } from '../ledger'

export default function MovementCard({ row, canEdit, onEdit, onDelete, compact = false }) {
  const t = TYPES[row.type] || TYPES.expense
  const negative = row.type !== 'transfer'
  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${t.chip}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${t.dot}`} />{t.label}
            </span>
            {row.legacy && <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/50 text-[10px] font-bold">قديم</span>}
            {row.type === 'expense' && row.bearer && (
              <span className="text-xs font-bold text-white/50">يتحمله: {BEARERS[row.bearer]}</span>
            )}
          </div>
          {row.type === 'transfer' && !compact && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
              {DIST.map((d) => row[d.key] ? (
                <span key={d.key} className="flex items-center gap-1.5 text-xs font-bold text-white/55">
                  <span className={`w-1.5 h-1.5 rounded-full ${d.dot} shrink-0`} />
                  {d.label}: <span className="text-white/85">{fmt(row[d.key])}</span>
                </span>
              ) : null)}
            </div>
          )}
          {row.notes && <p className="text-white/60 text-xs mt-1.5 leading-relaxed">{row.notes}</p>}
          {row.ref && (
            <p className="text-white/35 text-[11px] font-bold mt-1 flex items-center gap-1"><Hash className="w-3 h-3" />{row.ref}</p>
          )}
        </div>
        <div className="text-left shrink-0">
          <p className={`font-display font-black text-lg leading-none ${negative ? 'text-rose-300' : 'text-primary'}`}>
            {negative ? '−' : ''}{fmt(row.amount)}
          </p>
          {canEdit && (onEdit || onDelete) && (
            <div className="flex gap-1 mt-2 justify-end">
              {onEdit && (
                <button onClick={() => onEdit(row)} className="w-10 h-10 flex items-center justify-center rounded-xl text-white/45 hover:text-primary hover:bg-white/5 transition" aria-label="تعديل">
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              {onDelete && (
                <button onClick={() => onDelete(row)} className="w-10 h-10 flex items-center justify-center rounded-xl text-white/45 hover:text-rose-400 hover:bg-rose-500/10 transition" aria-label="حذف">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
