import { useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { ChevronRight, ChevronLeft } from 'lucide-react'
import { fmt, todayStr, currentMonth, monthLabel, dayLabel, CURRENCY } from '../format'
import { PARTIES, TYPES, delta, r2 } from '../ledger'
import { useRows, useTotals } from '../hooks/useLedger'
import { ExportButtons, DateRange } from '../components/ui'
import { exportDoc } from '../exporter'

function shiftMonth(ym, k) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + k, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function shiftDay(ymd, k) {
  const d = new Date(ymd + 'T12:00:00')
  d.setDate(d.getDate() + k)
  return d.toISOString().slice(0, 10)
}
function monthEnd(ym) {
  const [y, m] = ym.split('-').map(Number)
  return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

export default function Statement() {
  const [params, setParams] = useSearchParams()
  const party = PARTIES.find((p) => p.key === params.get('party')) ? params.get('party') : 'ahmed'
  const P = PARTIES.find((p) => p.key === party)
  const [mode, setMode] = useState('month') // day | month | range
  const [day, setDay] = useState(todayStr())
  const [month, setMonth] = useState(currentMonth())
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const start = mode === 'day' ? day : mode === 'month' ? `${month}-01` : from
  const end = mode === 'day' ? day : mode === 'month' ? monthEnd(month) : to

  const rangeF = useMemo(() => {
    const d = {}
    if (start) d.gte = start
    if (end) d.lte = end
    return Object.keys(d).length ? { date: d } : {}
  }, [start, end])
  const openF = useMemo(() => ({ date: { lt: start || '0000-00-00' } }), [start])

  const { rows, loading } = useRows(rangeF)
  const { totals: openT } = useTotals(openF)
  const opening = openT ? (party === 'cash' ? openT.cash : openT.bal[party]) : 0

  const lines = useMemo(() => {
    let bal = opening || 0
    const out = []
    for (const r of rows) {
      const d = delta(r)[party]
      if (!d) continue
      bal = r2(bal + d)
      out.push({ row: r, in: d > 0 ? d : 0, out: d < 0 ? -d : 0, bal })
    }
    return out
  }, [rows, party, opening])

  const totIn = r2(lines.reduce((s, l) => s + l.in, 0))
  const totOut = r2(lines.reduce((s, l) => s + l.out, 0))
  const closing = r2((opening || 0) + totIn - totOut)
  const periodText = mode === 'day' ? day : mode === 'month' ? monthLabel(month) : `${from || 'البداية'} ← ${to || 'اليوم'}`

  async function runExport(kind) {
    await exportDoc(kind, {
      title: `كشف حساب ${P.label.replace('رصيد ', '')} — ${periodText}`,
      filename: `كشف-حساب-${party}`,
      summary: [
        { label: 'رصيد أول المدة', value: fmt(opening) },
        { label: 'إجمالي الداخل', value: fmt(totIn) },
        { label: 'إجمالي الخارج', value: fmt(totOut) },
        { label: 'رصيد آخر المدة', value: fmt(closing) },
      ],
      sheets: [{
        name: 'كشف الحساب',
        columns: [
          { header: 'التاريخ', key: 'date' }, { header: 'البيان', key: 'desc' }, { header: 'الرقم المرجعي', key: 'ref' },
          { header: 'داخل', key: 'in' }, { header: 'خارج', key: 'out' }, { header: 'الرصيد', key: 'bal' },
        ],
        rows: lines.map((l) => ({
          date: l.row.date,
          desc: TYPES[l.row.type].label + (l.row.notes ? ' — ' + l.row.notes : ''),
          ref: l.row.ref || '',
          in: l.in || '', out: l.out || '', bal: l.bal,
        })),
      }],
    })
  }

  const tabCls = (on) => `flex-1 px-3 py-2 rounded-lg text-sm font-bold transition ${on ? 'bg-primary text-emerald-950' : 'text-white/55'}`

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-4">
        <h1 className="font-display font-black text-2xl">كشف الحساب</h1>

        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {PARTIES.map((p) => (
            <button
              key={p.key}
              onClick={() => setParams({ party: p.key })}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-sm font-bold border transition ${party === p.key ? 'bg-white/15 border-white/30 text-white' : 'bg-white/5 border-white/10 text-white/55 hover:bg-white/10'}`}
            >
              {p.label.replace('رصيد ', '')}
            </button>
          ))}
        </div>

        <div className="flex rounded-xl bg-white/5 p-1">
          <button onClick={() => setMode('day')} className={tabCls(mode === 'day')}>يومي</button>
          <button onClick={() => setMode('month')} className={tabCls(mode === 'month')}>شهري</button>
          <button onClick={() => setMode('range')} className={tabCls(mode === 'range')}>فترة</button>
        </div>

        {mode === 'range' ? (
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        ) : (
          <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-3 py-2">
            <button onClick={() => mode === 'day' ? setDay((d) => shiftDay(d, -1)) : setMonth((m) => shiftMonth(m, -1))} className="p-2.5 rounded-xl text-white/60 hover:text-primary hover:bg-white/5 transition" aria-label="السابق">
              <ChevronRight className="w-5 h-5" />
            </button>
            <span className="font-display font-extrabold text-lg">{mode === 'day' ? dayLabel(day) : monthLabel(month)}</span>
            <button onClick={() => mode === 'day' ? setDay((d) => shiftDay(d, 1)) : setMonth((m) => shiftMonth(m, 1))} className="p-2.5 rounded-xl text-white/60 hover:text-primary hover:bg-white/5 transition" aria-label="التالي">
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <p className="text-white/50 text-xs font-bold mb-1">رصيد أول المدة</p>
            <p className="font-display font-black text-xl">{fmt(opening)}</p>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <p className="text-white/50 text-xs font-bold mb-1">داخل</p>
            <p className="font-display font-black text-xl text-primary">+{fmt(totIn)}</p>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <p className="text-white/50 text-xs font-bold mb-1">خارج</p>
            <p className="font-display font-black text-xl text-rose-300">−{fmt(totOut)}</p>
          </div>
          <div className="rounded-2xl bg-primary/10 border border-primary/25 p-4">
            <p className="text-white/60 text-xs font-bold mb-1">رصيد آخر المدة</p>
            <p className={`font-display font-black text-xl ${closing < 0 ? 'text-rose-400' : P.color}`}>{fmt(closing)} <span className="text-xs">{CURRENCY}</span></p>
          </div>
        </section>

        <ExportButtons run={runExport} disabled={loading} />

        {party === 'sameh' && (
          <Link to="/sameh" className="flex items-center justify-between rounded-2xl bg-primary/10 border border-primary/25 px-4 py-3 text-sm font-bold text-primary active:scale-[0.99] transition">
            <span>تفسير رصيد سامح: التحويلات − السحوبات − المصروفات</span><ChevronLeft className="w-4 h-4" />
          </Link>
        )}

        <section className="rounded-3xl bg-white/[0.03] border border-white/10 overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-4 py-2.5 text-[11px] font-bold text-white/45 border-b border-white/10">
            <span>البيان</span><span className="w-16 text-left">داخل</span><span className="w-16 text-left">خارج</span><span className="w-20 text-left">الرصيد</span>
          </div>
          {loading && lines.length === 0 ? (
            <div className="p-4 space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-10 rounded-xl bg-white/5 animate-pulse" />)}</div>
          ) : lines.length === 0 ? (
            <p className="text-white/40 text-sm text-center py-8">مفيش حركات على الحساب ده في الفترة دي</p>
          ) : (
            lines.map((l) => (
              <div key={l.row.source + l.row.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-4 py-3 border-b border-white/5 last:border-0 items-center">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white/85 truncate">{TYPES[l.row.type].label}{l.row.legacy ? ' (قديم)' : ''}</p>
                  <p className="text-[11px] text-white/40 truncate">{l.row.date}{l.row.notes ? ' · ' + l.row.notes : ''}{l.row.ref ? ' · #' + l.row.ref : ''}</p>
                </div>
                <span className="w-16 text-left text-sm font-bold text-primary">{l.in ? fmt(l.in) : ''}</span>
                <span className="w-16 text-left text-sm font-bold text-rose-300">{l.out ? fmt(l.out) : ''}</span>
                <span className={`w-20 text-left font-display font-black ${l.bal < 0 ? 'text-rose-400' : 'text-white'}`}>{fmt(l.bal)}</span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  )
}
