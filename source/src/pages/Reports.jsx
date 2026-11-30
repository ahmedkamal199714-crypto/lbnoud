import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, ChevronLeft, Trophy, TrendingUp, CalendarOff } from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import Chart from '../components/Chart'
import { fmt, currentMonth, monthLabel, dayLabel, todayStr, CAPITAL, CURRENCY } from '../format'
import { DIST, r2, delta } from '../ledger'
import { useTotals, useRows } from '../hooks/useLedger'
import { useLedgerData } from '../hooks/LedgerData'
import { ExportButtons, DateRange } from '../components/ui'
import { exportDoc } from '../exporter'

function shiftMonth(ym, k) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + k, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']

function Kpi({ label, value, tone = 'text-white', sub }) {
  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
      <p className="text-white/50 text-xs font-bold mb-1">{label}</p>
      <p className={`font-display font-black text-lg md:text-xl ${tone}`}>{fmt(value)}</p>
      {sub && <p className="text-[11px] font-bold text-white/35 mt-0.5">{sub}</p>}
    </div>
  )
}

export default function Reports() {
  const [mode, setMode] = useState('month')
  const [month, setMonth] = useState(currentMonth())
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [year, setYear] = useState(Number(currentMonth().slice(0, 4)))
  const [day, setDay] = useState(todayStr())
  const donutRef = useRef(null)
  const [missingDays, setMissingDays] = useState({ key: '', loading: true, count: null, total: 0, error: false })

  const filter = useMemo(() => {
    if (mode === 'month') return { month }
    if (mode === 'day') return { date: day }
    const d = {}
    if (from) d.gte = from
    if (to) d.lte = to
    return Object.keys(d).length ? { date: d } : {}
  }, [mode, month, day, from, to])

  const { totals: T, loading } = useTotals(filter)
  const { rows, loading: rowsLoading, error: rowsError } = useRows(filter)
  const { rows: allRows } = useLedgerData()
  const capTick = useLiveShared('capital', { limit: 1, order: '-updatedAt' }).data
  const [capital, setCapital] = useState({ period: 0, all: 0 })
  const [yearly, setYearly] = useState(null)

  // Calendar days are display-only: no zero-valued records are written.
  const today = todayStr()
  const dayWindow = useMemo(() => {
    let start, end
    if (mode === 'month') {
      start = `${month}-01`
      const [y, m] = month.split('-').map(Number)
      end = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
    } else if (mode === 'day') {
      start = day
      end = day
    } else {
      // With an open start, use the first recorded movement in this report.
      start = from || rows[0]?.date || ''
      end = to || today
    }
    if (end > today) end = today
    const total = start && end && start <= end
      ? Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1 : 0
    return { start, end, total, invalid: Boolean(from && to && from > to && mode === 'range') }
  }, [mode, month, day, from, to, rows, today])
  const dayWindowKey = `${dayWindow.start}|${dayWindow.end}|${dayWindow.total}`

  useEffect(() => {
    let alive = true
    const { start, end, total } = dayWindow
    setMissingDays({ key: dayWindowKey, loading: true, count: null, total, error: false })
    if (rowsLoading || rowsError) {
      if (rowsError) setMissingDays({ key: dayWindowKey, loading: false, count: null, total, error: true })
      return () => { alive = false }
    }
    if (!total) {
      setMissingDays({ key: dayWindowKey, loading: false, count: start ? 0 : null, total, error: false })
      return () => { alive = false }
    }
    // Distinct days in the window that have at least one transfer (from the shared loaded copy).
    const dates = new Set()
    for (const r of allRows) {
      if (r.type === 'transfer' && r.date >= start && r.date <= end) dates.add(r.date)
    }
    setMissingDays({ key: dayWindowKey, loading: false, count: total - dates.size, total, error: false })
    return () => { alive = false }
  }, [dayWindowKey, rowsLoading, rowsError, allRows])

  useEffect(() => {
    const svg = donutRef.current?.querySelector('svg')
    // Keep the chart's generated donut; crop its default legend for the custom key below.
    if (svg) svg.setAttribute('viewBox', '50 38 300 300')
  })

  useEffect(() => {
    let alive = true
    Promise.all([db.sumShared('capital', 'amount', filter), db.sumShared('capital', 'amount')])
      .then(([p, a]) => alive && setCapital({ period: Number(p) || 0, all: Number(a) || 0 }))
      .catch(() => {})
    return () => { alive = false }
  }, [JSON.stringify(filter), capTick])

  useEffect(() => {
    // Same sums as before (transfer amount + legacy total; Ahmed income + legacy myProfit), from the loaded copy.
    const lo = `${year - 1}-01`, hi = `${year}-12`
    const tr = new Map(), ah = new Map()
    const add = (m, k, v) => m.set(k, r2((m.get(k) || 0) + (Number(v) || 0)))
    for (const r of allRows) {
      const mk = r.raw?.month ?? String(r.date || '').slice(0, 7)
      if (!(mk >= lo && mk <= hi)) continue
      if (r.source === 'movements' && r.type === 'transfer') { add(tr, mk, r.raw?.amount); add(ah, mk, r.raw?.ahmed) }
      else if (r.source === 'entries') { add(tr, mk, r.raw?.total); add(ah, mk, r.raw?.myProfit) }
    }
    const series = (y, map) => MONTHS.map((_, i) => map.get(`${y}-${String(i + 1).padStart(2, '0')}`) || 0)
    setYearly({
      cur: series(year, tr), prev: series(year - 1, tr),
      curA: series(year, ah), prevA: series(year - 1, ah),
    })
  }, [year, allRows])

  // Daily breakdown from the full row set of the period.
  const daily = useMemo(() => {
    const map = new Map()
    for (const r of rows) {
      if (!map.has(r.date)) map.set(r.date, { date: r.date, transfer: 0, ahmed: 0, sameh: 0, rent: 0, special: 0, withdrawals: 0, payments: 0, expenses: 0 })
      const d = map.get(r.date)
      if (r.type === 'transfer') {
        d.transfer = r2(d.transfer + r.amount)
        for (const x of DIST) d[x.key] = r2(d[x.key] + r[x.key])
      } else if (r.type === 'sameh_withdrawal') d.withdrawals = r2(d.withdrawals + r.amount)
      else if (r.type === 'expense') d.expenses = r2(d.expenses + r.amount)
      else d.payments = r2(d.payments + r.amount)
      d.ahmedNet = r2((d.ahmedNet || 0) + delta(r).ahmed)
    }
    return [...map.values()].sort((a, b) => (a.date < b.date ? 1 : -1))
  }, [rows])

  const transferDays = daily.filter((d) => d.transfer > 0)
  const avgTransfer = transferDays.length ? r2(transferDays.reduce((s, d) => s + d.transfer, 0) / transferDays.length) : 0
  const avgAhmed = transferDays.length ? r2(transferDays.reduce((s, d) => s + d.ahmed, 0) / transferDays.length) : 0
  const top = transferDays.reduce((best, d) => (!best || d.transfer > best.transfer ? d : best), null)
  const periodText = mode === 'month' ? monthLabel(month) : mode === 'day' ? dayLabel(day) : `${from || 'البداية'} ← ${to || 'اليوم'}`
  const distribution = T ? DIST.map((d, i) => ({ ...d, amount: [T.ahmedIn, T.samehIn, T.rentIn, T.specialIn][i] })) : []
  const distributionTotal = T ? r2(T.ahmedIn + T.samehIn + T.rentIn + T.specialIn) : 0
  const daysPending = missingDays.loading || missingDays.key !== dayWindowKey || rowsLoading

  const kpis = T ? [
    { label: 'إجمالي التحويلات', value: T.transfers, tone: 'text-primary' },
    { label: 'دخل أحمد', value: T.ahmedIn },
    { label: 'دخل سامح', value: T.samehIn },
    { label: 'إيجار المحل', value: T.rentIn },
    { label: 'المبالغ الخاصة بسامح', value: T.specialIn },
    { label: 'سحوبات سامح', value: T.withdrawals, tone: 'text-emerald-300' },
    { label: 'دفع الإيجار', value: T.rentPaid, tone: 'text-sky-300' },
    { label: 'دفع المبلغ الخاص', value: T.specialPaid, tone: 'text-violet-300' },
    { label: 'المصروفات', value: T.expenses, tone: 'text-rose-300', sub: `أحمد ${fmt(T.expAhmed)} · سامح ${fmt(T.expSameh)}` },
  ] : []
  const nets = T ? [
    { label: 'صافي أحمد في الفترة', value: T.bal.ahmed },
    { label: 'صافي سامح في الفترة', value: T.bal.sameh },
    { label: 'صافي الإيجار في الفترة', value: T.bal.rent },
    { label: 'صافي الخاص بسامح', value: T.bal.special },
  ] : []

  async function runExport(kind) {
    await exportDoc(kind, {
      title: `تقرير لبنود — ${periodText}`,
      filename: 'تقرير-لبنود',
      summary: [
        ...kpis.map((k) => ({ label: k.label, value: fmt(k.value) })),
        ...nets.map((k) => ({ label: k.label, value: fmt(k.value) })),
        { label: 'متوسط التحويل اليومي', value: fmt(avgTransfer) },
        { label: 'متوسط دخل أحمد اليومي', value: fmt(avgAhmed) },
        { label: 'أعلى يوم', value: top ? `${top.date} — ${fmt(top.transfer)}` : '—' },
        { label: `${CAPITAL.label} في الفترة`, value: fmt(capital.period) },
      ],
      sheets: [{
        name: 'التقرير اليومي',
        columns: [
          { header: 'التاريخ', key: 'date' }, { header: 'التحويل', key: 'transfer' },
          ...DIST.map((d) => ({ header: d.label, key: d.key })),
          { header: 'سحوبات سامح', key: 'withdrawals' }, { header: 'مدفوعات', key: 'payments' }, { header: 'مصروفات', key: 'expenses' },
        ],
        rows: daily,
      }],
    })
  }

  const tabCls = (on) => `flex-1 px-3 py-2 rounded-lg text-sm font-bold transition ${on ? 'bg-primary text-emerald-950' : 'text-white/55'}`
  const atCurrent = month >= currentMonth()

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-5">
        <h1 className="font-display font-black text-2xl">التقارير</h1>

        <div className="flex rounded-xl bg-white/5 p-1">
          <button onClick={() => setMode('month')} className={tabCls(mode === 'month')}>شهري</button>
          <button onClick={() => setMode('day')} className={tabCls(mode === 'day')}>يومي</button>
          <button onClick={() => setMode('range')} className={tabCls(mode === 'range')}>من تاريخ إلى تاريخ</button>
        </div>

        {mode === 'month' ? (
          <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-3 py-2">
            <button onClick={() => setMonth((m) => shiftMonth(m, -1))} className="p-2.5 rounded-xl text-white/60 hover:text-primary hover:bg-white/5 transition" aria-label="الشهر السابق">
              <ChevronRight className="w-5 h-5" />
            </button>
            <span className="font-display font-extrabold text-lg">{monthLabel(month)}</span>
            <button onClick={() => !atCurrent && setMonth((m) => shiftMonth(m, 1))} disabled={atCurrent} className="p-2.5 rounded-xl text-white/60 hover:text-primary hover:bg-white/5 transition disabled:opacity-25" aria-label="الشهر التالي">
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
        ) : mode === 'day' ? (
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <span className="text-sm font-bold text-white/60">تاريخ التقرير</span>
            <input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="min-h-11 rounded-xl bg-white/5 border border-white/10 px-3 text-white" />
          </label>
        ) : (
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        )}

        <section className="rounded-3xl bg-gradient-to-br from-emerald-900/60 to-[rgb(10_17_14)] border border-primary/20 p-6 text-center">
          <p className="text-white/50 text-sm font-bold mb-2">إجمالي تحويلات {periodText}</p>
          {loading && !T ? (
            <div className="h-10 w-48 mx-auto rounded bg-white/10 animate-pulse" />
          ) : (
            <p className="font-display font-black text-4xl text-primary">{fmt(T?.transfers)} <span className="text-base text-primary/70">{CURRENCY}</span></p>
          )}
          <p className="text-white/40 text-xs mt-2 font-bold">{T?.count || 0} حركة · {transferDays.length} يوم فيه تحويل</p>
        </section>

        <section className="rounded-2xl bg-white/5 border border-primary/20 p-4 md:p-5 flex items-start justify-between gap-4" aria-live="polite">
          <div>
            <p className="text-white/65 text-sm font-bold flex items-center gap-2"><CalendarOff className="w-4 h-4 text-primary" />أيام بدون تحويلات</p>
            <p className="text-white/40 text-xs mt-2">
              {dayWindow.invalid ? 'تاريخ البداية يجب أن يسبق تاريخ النهاية' : dayWindow.start ? `${dayWindow.start} ← ${dayWindow.end} · ${fmt(dayWindow.total)} يومًا` : 'حدد تاريخ البداية لحساب الأيام'}
            </p>
            <p className="text-white/35 text-[11px] mt-1">التحويلات فقط · لا تُحتسب السحوبات أو المدفوعات · الأيام المستقبلية مستبعدة</p>
          </div>
          <div className="shrink-0 text-left">
            <p className="font-display font-black text-3xl text-primary">{daysPending ? '…' : missingDays.error || dayWindow.invalid || missingDays.count === null ? '—' : fmt(missingDays.count)}</p>
            <p className="text-xs text-white/45 mt-1">{missingDays.error ? 'تعذر تحميل المؤشر' : 'أيام'}</p>
          </div>
        </section>

        <ExportButtons run={runExport} disabled={loading} />

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <p className="text-white/50 text-xs font-bold mb-1 flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5" />متوسط التحويل اليومي</p>
            <p className="font-display font-black text-2xl text-primary">{fmt(avgTransfer)}</p>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <p className="text-white/50 text-xs font-bold mb-1 flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5" />متوسط دخل أحمد اليومي</p>
            <p className="font-display font-black text-2xl">{fmt(avgAhmed)}</p>
          </div>
          <div className="rounded-2xl bg-amber-400/[0.06] border border-amber-400/25 p-4">
            <p className="text-amber-200/70 text-xs font-bold mb-1 flex items-center gap-1.5"><Trophy className="w-3.5 h-3.5" />أعلى يوم</p>
            {top ? (
              <p className="font-display font-black text-2xl text-amber-300">{fmt(top.transfer)} <span className="text-xs font-bold text-white/50">{dayLabel(top.date)}</span></p>
            ) : <p className="text-white/40 text-sm">—</p>}
          </div>
        </section>

        <section>
          <h2 className="font-display font-extrabold text-lg mb-3">إجماليات الفترة</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {kpis.map((k) => <Kpi key={k.label} {...k} />)}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
            {nets.map((k) => <Kpi key={k.label} {...k} tone={k.value < 0 ? 'text-rose-400' : 'text-white'} />)}
          </div>
        </section>

        {T && T.transfers > 0 && (
          <section className="rounded-3xl bg-gradient-to-br from-white/[0.05] to-transparent border border-white/10 p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <h2 className="font-display font-extrabold text-lg">توزيع التحويلات</h2>
              <span className="text-xs text-white/40 font-bold">{periodText}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8 items-center">
              <div ref={donutRef} className="relative w-full max-w-[320px] mx-auto aspect-square rounded-full bg-[rgb(10_17_14)] shadow-xl shadow-black/20">
                <style>{`
                  .reports-distribution svg > rect { fill: transparent; }
                  .reports-distribution svg > text { display: none; }
                  .reports-distribution svg > circle[fill="#fff"] { fill: rgb(10 17 14); }
                  .reports-distribution svg [fill="#2563eb"] { fill: #d6b25e; }
                  .reports-distribution svg [fill="#16a34a"] { fill: #34d399; }
                  .reports-distribution svg [fill="#dc2626"] { fill: #38bdf8; }
                  .reports-distribution svg [fill="#d97706"] { fill: #a78bfa; }
                `}</style>
                <Chart className="reports-distribution" spec={{ kind: 'donut', labels: DIST.map((d) => d.label), series: [{ name: 'التوزيع', data: distribution.map((d) => d.amount) }] }} />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-20 text-center">
                  <p className="text-[11px] font-bold text-white/45">إجمالي التوزيع</p>
                  <p className="font-display font-black text-xl sm:text-2xl text-primary mt-1 break-all">{fmt(distributionTotal)}</p>
                  <p className="text-[11px] text-white/35 mt-1">{CURRENCY}</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {distribution.map((d) => (
                  <div key={d.key} className="rounded-2xl bg-white/[0.035] border border-white/5 px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.06] transition">
                    <div className="flex items-center gap-2.5 min-w-0"><span className={`w-2.5 h-2.5 rounded-full shrink-0 ${d.dot}`} /><span className="text-sm font-bold text-white/75">{d.label}</span></div>
                    <div className="text-left shrink-0"><p className={`font-display font-extrabold text-base ${d.color}`}>{fmt(d.amount)} <span className="text-[10px] font-normal text-white/35">{CURRENCY}</span></p><p className="text-xs text-white/45 mt-0.5">{fmt(distributionTotal ? r2(d.amount / distributionTotal * 100) : 0)}٪</p></div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="rounded-3xl bg-white/[0.03] border border-white/10 overflow-hidden">
          <h2 className="font-display font-extrabold text-lg p-5 pb-3">التقرير اليومي</h2>
          {daily.length === 0 ? (
            <p className="text-white/40 text-sm text-center pb-8">مفيش حركات في الفترة دي</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="text-[11px] text-white/45 border-y border-white/10">
                    <th className="text-right font-bold px-4 py-2">التاريخ</th>
                    <th className="text-right font-bold px-2 py-2">التحويل</th>
                    {DIST.map((d) => <th key={d.key} className="text-right font-bold px-2 py-2">{d.label}</th>)}
                    <th className="text-right font-bold px-2 py-2">سحوبات</th>
                    <th className="text-right font-bold px-2 py-2">مدفوعات</th>
                    <th className="text-right font-bold px-4 py-2">مصروفات</th>
                  </tr>
                </thead>
                <tbody>
                  {daily.map((d) => (
                    <tr key={d.date} className={`border-b border-white/5 ${top && top.date === d.date ? 'bg-amber-400/[0.06]' : ''}`}>
                      <td className="px-4 py-2.5 font-bold text-white/75 whitespace-nowrap">{d.date}</td>
                      <td className="px-2 py-2.5 font-display font-black text-primary">{fmt(d.transfer)}</td>
                      {DIST.map((x) => <td key={x.key} className="px-2 py-2.5 text-white/70">{fmt(d[x.key])}</td>)}
                      <td className="px-2 py-2.5 text-emerald-300">{fmt(d.withdrawals)}</td>
                      <td className="px-2 py-2.5 text-sky-300">{fmt(d.payments)}</td>
                      <td className="px-4 py-2.5 text-rose-300">{fmt(d.expenses)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-extrabold text-lg">المقارنة السنوية</h2>
            <div className="flex items-center gap-1">
              <button onClick={() => setYear((y) => y - 1)} className="p-2 rounded-xl text-white/60 hover:text-primary hover:bg-white/5" aria-label="السنة السابقة"><ChevronRight className="w-5 h-5" /></button>
              <span className="font-display font-extrabold">{year} مقابل {year - 1}</span>
              <button onClick={() => setYear((y) => y + 1)} className="p-2 rounded-xl text-white/60 hover:text-primary hover:bg-white/5" aria-label="السنة التالية"><ChevronLeft className="w-5 h-5" /></button>
            </div>
          </div>
          {!yearly ? (
            <div className="h-40 rounded-2xl bg-white/5 animate-pulse" />
          ) : (
            <>
              <Chart spec={{ kind: 'bar', labels: MONTHS, series: [{ name: `تحويلات ${year - 1}`, data: yearly.prev }, { name: `تحويلات ${year}`, data: yearly.cur }] }} />
              <div className="grid grid-cols-2 gap-3 mt-4">
                {[
                  { label: 'إجمالي التحويلات', a: yearly.cur, b: yearly.prev },
                  { label: 'إجمالي دخل أحمد', a: yearly.curA, b: yearly.prevA },
                ].map((x) => {
                  const A = r2(x.a.reduce((s, v) => s + v, 0))
                  const B = r2(x.b.reduce((s, v) => s + v, 0))
                  const pct = B ? Math.round(((A - B) / B) * 100) : null
                  return (
                    <div key={x.label} className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
                      <p className="text-white/50 text-xs font-bold mb-1">{x.label}</p>
                      <p className="font-display font-black text-lg">{fmt(A)} <span className="text-xs text-white/40">({year})</span></p>
                      <p className="text-xs font-bold text-white/45">{fmt(B)} في {year - 1}{pct !== null && <span className={pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}> · {pct >= 0 ? '+' : ''}{pct}%</span>}</p>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-amber-400/[0.06] border border-amber-400/25 px-5 py-4 flex items-center justify-between">
            <span className="font-bold text-amber-200/80">{CAPITAL.label} — {periodText}</span>
            <span className="font-display font-black text-xl text-amber-300">{fmt(capital.period)}</span>
          </div>
          <div className="rounded-2xl bg-amber-400/[0.06] border border-amber-400/25 px-5 py-4 flex items-center justify-between">
            <span className="font-bold text-amber-200/80">{CAPITAL.label} منذ البداية</span>
            <span className="font-display font-black text-xl text-amber-300">{fmt(capital.all)}</span>
          </div>
        </section>
      </div>
    </div>
  )
}
