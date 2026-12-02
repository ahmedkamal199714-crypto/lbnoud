import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, CheckCircle2, AlertTriangle } from 'lucide-react'
import { fmt, CURRENCY } from '../format'
import { TYPES, delta, r2 } from '../ledger'
import { useRows, useTotals } from '../hooks/useLedger'

const GROUPS = [
  { key: 'transfer', label: 'حصته من التحويلات', sign: '+' },
  { key: 'sameh_withdrawal', label: 'السحوبات', sign: '−' },
  { key: 'expense', label: 'حصته من المصروفات', sign: '−' },
]

export default function Sameh() {
  const { rows, loading } = useRows({})
  const { totals } = useTotals({})

  const data = useMemo(() => {
    const out = { transfer: [], sameh_withdrawal: [], expense: [], other: [] }
    for (const r of rows) {
      const d = r2(delta(r).sameh)
      if (!d) continue
      const g = out[r.type] ? r.type : 'other'
      out[g].push({ row: r, d })
    }
    const sum = (a) => r2(a.reduce((s, x) => s + x.d, 0))
    const sums = { transfer: sum(out.transfer), sameh_withdrawal: sum(out.sameh_withdrawal), expense: sum(out.expense), other: sum(out.other) }
    const total = r2(sums.transfer + sums.sameh_withdrawal + sums.expense + sums.other)
    return { out, sums, total }
  }, [rows])

  const shown = totals ? totals.bal.sameh : null
  const match = shown != null && Math.abs(shown - data.total) < 0.005
  const col = (v) => (v < 0 ? 'text-rose-300' : v > 0 ? 'text-primary' : 'text-white/70')

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-4">
        <div className="flex items-center gap-2">
          <Link to="/statement?party=sameh" aria-label="رجوع" className="p-2 rounded-xl text-white/60 hover:bg-white/5"><ChevronRight className="w-5 h-5" /></Link>
          <h1 className="font-display font-black text-2xl">تفسير رصيد سامح</h1>
        </div>
        <p className="text-white/50 text-sm">كل حركة أثّرت على رصيده، مجمّعة. المجموع بيطابق الرصيد الظاهر في الرئيسية وكشف الحساب.</p>

        {loading ? (
          <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse" />)}</div>
        ) : (
          <>
            <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-5 space-y-2">
              <h2 className="font-display font-extrabold text-lg mb-2">المعادلة</h2>
              {GROUPS.map((g) => (
                <div key={g.key} className="flex items-center justify-between text-sm">
                  <span className="text-white/70 font-bold">{g.label} ({g.sign})</span>
                  <span className={`font-display font-black ${col(data.sums[g.key])}`}>{fmt(data.sums[g.key])}</span>
                </div>
              ))}
              {data.out.other.length > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-white/70 font-bold">حركات أخرى</span>
                  <span className={`font-display font-black ${col(data.sums.other)}`}>{fmt(data.sums.other)}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-white/10 pt-3 mt-2">
                <span className="font-extrabold">الرصيد</span>
                <span className={`font-display font-black text-xl ${data.total < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{fmt(data.total)} <span className="text-xs">{CURRENCY}</span></span>
              </div>
              <p className={`flex items-center gap-1.5 text-xs font-bold ${match ? 'text-emerald-300' : 'text-rose-300'}`}>
                {match ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                {match ? `المجموع مطابق لرصيد سامح (${fmt(shown)})` : shown == null ? 'جارٍ مطابقة الرصيد…' : `المجموع لا يطابق الرصيد الظاهر (${fmt(shown)})`}
              </p>
              <p className="text-white/45 text-xs pt-1">الفرق بين الرصيد والسحوبات = حصته من التحويلات − حصته من المصروفات = {fmt(r2(data.sums.transfer + data.sums.expense))}</p>
            </section>

            {[...GROUPS, { key: 'other', label: 'حركات أخرى' }].map((g) => data.out[g.key].length > 0 && (
              <section key={g.key} className="rounded-3xl bg-white/[0.03] border border-white/10 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                  <h3 className="font-display font-extrabold">{g.label} <span className="text-white/40 text-xs font-bold">({data.out[g.key].length})</span></h3>
                  <span className={`font-display font-black ${col(data.sums[g.key])}`}>{fmt(data.sums[g.key])}</span>
                </div>
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-4 py-2 text-[11px] font-bold text-white/45 border-b border-white/10">
                  <span>البيان</span><span className="w-20 text-left">المبلغ الكلي</span><span className="w-20 text-left">أثره عليه</span>
                </div>
                {data.out[g.key].map(({ row, d }) => (
                  <div key={row.source + row.id} className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-4 py-3 border-b border-white/5 last:border-0 items-center">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white/85 truncate">{TYPES[row.type]?.label}{row.legacy ? ' (قديم)' : ''}</p>
                      <p className="text-[11px] text-white/40 truncate">{row.date}{row.notes ? ' · ' + row.notes : ''}{row.ref ? ' · #' + row.ref : ''}</p>
                    </div>
                    <span className="w-20 text-left text-sm font-bold text-white/70">{fmt(row.amount)}</span>
                    <span className={`w-20 text-left font-display font-black ${col(d)}`}>{fmt(d)}</span>
                  </div>
                ))}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
