import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, AlertTriangle, CheckCircle2, Plus } from 'lucide-react'
import { fmt, todayStr, dayLabel, currentMonth, monthLabel, CURRENCY } from '../format'
import { TYPES, TYPE_KEYS, DIST, PARTIES } from '../ledger'
import { useTotals, useRows } from '../hooks/useLedger'
import { useAccess } from '../hooks/useAccess'
import MovementCard from '../components/MovementCard'
import MovementDialogs from '../components/MovementDialogs'

function Stat({ label, value, tone = 'text-white', to }) {
  const inner = (
    <>
      <p className="text-white/50 text-xs font-bold mb-1">{label}</p>
      <p className={`font-display font-black text-xl md:text-2xl ${tone}`}>
        {fmt(value)} <span className="text-xs text-white/35">{CURRENCY}</span>
      </p>
    </>
  )
  const cls = 'rounded-2xl bg-white/5 border border-white/10 p-4 block'
  return to ? <Link to={to} className={`${cls} hover:bg-white/10 transition`}>{inner}</Link> : <div className={cls}>{inner}</div>
}

export default function Home() {
  const { canEdit } = useAccess()
  const today = todayStr()
  const month = currentMonth()
  const all = useTotals({})
  const day = useTotals({ date: today })
  const mon = useTotals({ month })
  const recent = useRows({ date: { gte: shiftDays(today, -30) } })
  const [adding, setAdding] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const T = all.totals
  const D = day.totals
  const M = mon.totals
  const last = [...recent.rows].reverse().slice(0, 6)

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-5">

        {/* Hero — today */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900/80 via-emerald-950 to-[rgb(10_17_14)] border border-primary/20 p-6">
          <div className="absolute -top-10 -left-10 w-40 h-40 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
          <p className="text-emerald-100/60 font-bold text-sm mb-1">{dayLabel(today)}</p>
          <p className="text-white/50 text-sm mb-3">تحويلات سامح النهارده</p>
          {day.loading && !D ? (
            <div className="h-10 w-40 rounded bg-white/10 animate-pulse" />
          ) : (
            <p className="font-display font-black text-4xl md:text-5xl text-primary leading-none">
              {fmt(D?.transfers)} <span className="text-lg text-primary/70">{CURRENCY}</span>
            </p>
          )}
          {D && D.transfers > 0 && (
            <div className="flex flex-wrap gap-x-4 gap-y-2 mt-4">
              {[
                { ...DIST[0], v: D.ahmedIn }, { ...DIST[1], v: D.samehIn }, { ...DIST[2], v: D.rentIn }, { ...DIST[3], v: D.specialIn },
              ].map((d) => d.v ? (
                <span key={d.key} className="flex items-center gap-1.5 text-sm font-bold text-white/70">
                  <span className={`w-2 h-2 rounded-full ${d.dot}`} />{d.label}: {fmt(d.v)}
                </span>
              ) : null)}
            </div>
          )}
          {D && (D.withdrawals || D.rentPaid || D.specialPaid || D.expenses) ? (
            <p className="text-sm font-bold text-rose-200/70 mt-3">
              خارج النهارده: {fmt(D.withdrawals + D.rentPaid + D.specialPaid + D.expenses)} {CURRENCY}
            </p>
          ) : null}
          {D && D.count === 0 && <p className="text-emerald-100/40 text-sm mt-4">لسه مفيش حركات متسجلة النهارده</p>}
        </section>

        {/* Quick add */}
        {canEdit && (
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {TYPE_KEYS.map((k, i) => (
              <button
                key={k}
                onClick={() => setAdding({ type: k })}
                className={`flex items-center justify-center gap-1.5 px-3 py-3 rounded-2xl border font-bold text-sm min-h-[52px] active:scale-[0.98] transition ${
                  i === 0 ? 'bg-primary text-emerald-950 border-primary col-span-2 sm:col-span-1' : `${TYPES[k].chip} hover:brightness-125`
                }`}
              >
                <Plus className="w-4 h-4" />{TYPES[k].label}
              </button>
            ))}
          </section>
        )}

        {/* Balances */}
        <section>
          <h2 className="font-display font-extrabold text-lg mb-3">الأرصدة المستحقة (من البداية)</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {PARTIES.filter((p) => p.key !== 'cash').map((p) => (
              <Stat key={p.key} label={p.label} value={T?.bal[p.key]} tone={(T?.bal[p.key] || 0) < 0 ? 'text-rose-400' : p.color} to={`/statement?party=${p.key}`} />
            ))}
          </div>
          {T && (
            <div className={`mt-3 rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${T.mismatch === 0 ? 'bg-amber-400/[0.06] border-amber-400/25' : 'bg-rose-500/10 border-rose-400/40'}`}>
              <span className="flex items-center gap-2 text-sm font-bold text-white/70">
                {T.mismatch === 0 ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertTriangle className="w-4 h-4 text-rose-400" />}
                النقدية المفروض تكون معاك
              </span>
              <span className="font-display font-black text-xl text-amber-300">{fmt(T.cash)} <span className="text-xs">{CURRENCY}</span></span>
            </div>
          )}
          {T && T.mismatch !== 0 && (
            <p className="text-rose-300 text-xs font-bold mt-2">تنبيه: النقدية لا تساوي مجموع الأرصدة — الفرق {fmt(T.mismatch)}</p>
          )}
        </section>

        {/* Totals */}
        <section>
          <h2 className="font-display font-extrabold text-lg mb-3">الإجماليات</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="إجمالي التحويلات" value={T?.transfers} tone="text-primary" />
            <Stat label="إجمالي دخل أحمد" value={T?.ahmedIn} />
            <Stat label="إجمالي دخل سامح" value={T?.samehIn} />
            <Stat label="إجمالي إيجار المحل" value={T?.rentIn} />
            <Stat label="إجمالي المبالغ الخاصة بسامح" value={T?.specialIn} />
            <Stat label="إجمالي سحوبات سامح" value={T?.withdrawals} tone="text-emerald-300" />
            <Stat label="إجمالي المصروفات" value={T?.expenses} tone="text-rose-300" />
            <Stat label={`تحويلات ${monthLabel(month)}`} value={M?.transfers} tone="text-primary" to="/reports" />
          </div>
        </section>

        {/* Recent */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-extrabold text-lg">آخر الحركات</h2>
            <Link to="/movements" className="flex items-center gap-1 text-primary text-sm font-bold">
              كل الحركات <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>
          {recent.loading && last.length === 0 ? (
            <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-16 rounded-2xl bg-white/5 animate-pulse" />)}</div>
          ) : last.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-white/40 text-sm">مفيش حركات في آخر 30 يوم</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {last.map((r) => (
                <div key={r.source + r.id}>
                  <p className="text-[11px] font-bold text-white/40 mb-1 px-1">{dayLabel(r.date)}</p>
                  <MovementCard row={r} canEdit={canEdit} onEdit={setEditing} onDelete={setDeleting} compact />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <MovementDialogs
        adding={adding} setAdding={setAdding}
        editing={editing} setEditing={setEditing}
        deleting={deleting} setDeleting={setDeleting}
      />
    </div>
  )
}

function shiftDays(ymd, days) {
  const d = new Date(ymd + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
