import { useRef, useState } from 'react'
import { db } from '../lib/db'
import { SCOPE, audit, expenseShares, r2 } from '../ledger'
import { readSpreadsheet } from '../lib/spreadsheet'
import { Upload, X, FileSpreadsheet, Check, AlertTriangle, Loader2 } from 'lucide-react'
import { fmt, CURRENCY } from '../format'

// Normalize Arabic/English header text: drop spaces, unify letter forms.
const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '') // diacritics + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, '')
    .trim()

const ALIASES = {
  date: ['التاريخ', 'تاريخ', 'اليوم', 'date', 'day'],
  ahmed: ['نصيب احمد', 'دخل احمد', 'احمد', 'مكسبي', 'مكسب', 'ربحي'],
  sameh: ['نصيب سامح', 'دخل سامح', 'سامح', 'نصيب الشريك', 'الشريك'],
  rent: ['ايجار', 'الايجار', 'ايجار المحل', 'rent'],
  special: ['خاص ب سامح', 'خاص بسامح', 'دخل خاص بسامح', 'مبلغ خاص بسامح', 'خاص سامح'],
  sameh_withdrawal: ['واصل سامح', 'سحب سامح', 'سحوبات سامح'],
  rent_payment: ['خصم الايجار', 'خصم ايجار', 'دفع الايجار', 'دفع ايجار المحل'],
  special_payment: ['دفع خاص سامح', 'دفع مبلغ خاص بسامح', 'دفع المبلغ الخاص'],
  exp_ahmed: ['مصروفات احمد', 'مصاريف احمد'],
  exp_sameh: ['مصروفات سامح', 'مصاريف سامح'],
  exp_half: ['مصروفات', 'المصروفات', 'مصروفات مشتركه', 'مصاريف'],
  notes: ['الملاحظات', 'ملاحظات', 'ملاحظه', 'notes', 'note'],
}

const HEADER_MAP = {}
for (const [field, aliases] of Object.entries(ALIASES)) {
  for (const a of aliases) HEADER_MAP[norm(a)] = field
}
const DATE_KEYS = new Set(ALIASES.date.map(norm))

const FIELDS = [
  { key: 'ahmed', label: 'توزيع: دخل أحمد' },
  { key: 'sameh', label: 'توزيع: دخل سامح' },
  { key: 'rent', label: 'توزيع: إيجار المحل' },
  { key: 'special', label: 'توزيع: مبلغ خاص بسامح' },
  { key: 'sameh_withdrawal', label: 'سحب سامح' },
  { key: 'rent_payment', label: 'دفع إيجار المحل' },
  { key: 'special_payment', label: 'دفع مبلغ خاص بسامح' },
  { key: 'exp_ahmed', label: 'مصروف يتحمله أحمد' },
  { key: 'exp_sameh', label: 'مصروف يتحمله سامح' },
  { key: 'exp_half', label: 'مصروف على الاثنين بالنصف' },
  { key: 'notes', label: 'الملاحظات' },
]
const NUM_FIELDS = FIELDS.filter((f) => f.key !== 'notes').map((f) => f.key)
const INCOME = ['ahmed', 'sameh', 'rent', 'special']
const SIMPLE = ['sameh_withdrawal', 'rent_payment', 'special_payment']
const EXP_BEARER = { exp_ahmed: 'ahmed', exp_sameh: 'sameh', exp_half: 'half' }

function toNum(v) {
  if (v == null || v === '') return 0
  if (typeof v === 'number') return v
  const s = String(v)
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[^\d.-]/g, '')
  const n = Number(s)
  return isNaN(n) ? 0 : n
}

function normalizeDate(v) {
  if (v == null) return ''
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10)
  const s = String(v).trim()
  if (!s) return ''
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const n = Number(s)
    if (n > 20000 && n < 80000) {
      const d = new Date(Math.round((Math.floor(n) - 25569) * 86400000))
      if (!isNaN(d)) return d.toISOString().slice(0, 10)
    }
    return ''
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})/)
  if (m) {
    const a = Number(m[1]), b = Number(m[2]), c = Number(m[3])
    if (a > 31) return `${a}-${String(b).padStart(2, '0')}-${String(c).padStart(2, '0')}`
    if (c > 31) return `${c}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`
  }
  const d = new Date(s)
  if (!isNaN(d) && d.getFullYear() > 2000) return d.toISOString().slice(0, 10)
  return ''
}

// Find the header row inside a sheet (the row containing a "date" cell).
function findHeader(rows) {
  const limit = Math.min(rows.length, 15)
  for (let i = 0; i < limit; i++) {
    const r = rows[i] || []
    const di = r.findIndex((c) => DATE_KEYS.has(norm(c)))
    if (di >= 0) return { headerIdx: i, dateIdx: di }
  }
  return null
}

export default function ImportExcel({ onImported, onClose }) {
  const inputRef = useRef(null)
  const [stage, setStage] = useState('pick') // pick | parsing | mapping | preview | importing | done | error
  const [fileName, setFileName] = useState('')
  const [sheets, setSheets] = useState([]) // [{ name, rows, headerIdx, dateIdx }]
  const [columns, setColumns] = useState([]) // [{ id, sheet, sheetIdx, colIdx, header }]
  const [colField, setColField] = useState({}) // columnId -> field
  const [preview, setPreview] = useState(null)
  const [skipExisting, setSkipExisting] = useState(true)
  const [error, setError] = useState('')
  const [imported, setImported] = useState({ transfers: 0, others: 0 })

  async function handleFile(file) {
    if (!file) return
    setFileName(file.name)
    setError('')
    setStage('parsing')
    try {
      const first = await readSpreadsheet(file, { header: false })
      const names = first.sheetNames && first.sheetNames.length ? first.sheetNames : [first.sheet || 'الملف']
      const parsed = []
      for (let i = 0; i < names.length; i++) {
        let res = first
        if (names.length > 1 && names[i] !== first.sheet) {
          try {
            res = await readSpreadsheet(file, { header: false, sheet: names[i] })
          } catch {
            continue
          }
        }
        const rows = (res.rows || []).map((r) => (Array.isArray(r) ? r : Object.values(r || {})))
        const h = findHeader(rows)
        if (h) parsed.push({ name: names[i], rows, ...h })
      }

      if (parsed.length === 0) {
        setError('مش لاقيين عمود «التاريخ» في أي شيت. تأكد إن الملف فيه عمود اسمه التاريخ.')
        setStage('error')
        return
      }

      const cols = []
      const auto = {}
      parsed.forEach((sh, si) => {
        const header = sh.rows[sh.headerIdx] || []
        header.forEach((cell, ci) => {
          const label = String(cell ?? '').trim()
          if (!label || ci === sh.dateIdx || label === 'م') return
          const id = `${si}:${ci}`
          cols.push({ id, sheet: sh.name, sheetIdx: si, colIdx: ci, header: label })
          const f = HEADER_MAP[norm(label)]
          if (f && f !== 'date') auto[id] = f
        })
      })

      setSheets(parsed)
      setColumns(cols)
      setColField(auto)
      setStage('mapping')
    } catch (e) {
      setError(e.message || 'مش قادرين نقرا الملف، تأكد إنه Excel أو CSV')
      setStage('error')
    }
  }

  async function buildPreview() {
    // Merge every sheet by date: one record per day.
    const byDate = new Map()
    let skippedRows = 0
    sheets.forEach((sh, si) => {
      const myCols = columns.filter((c) => c.sheetIdx === si && colField[c.id])
      for (let r = sh.headerIdx + 1; r < sh.rows.length; r++) {
        const row = sh.rows[r] || []
        const date = normalizeDate(row[sh.dateIdx])
        if (!date) { skippedRows++; continue }
        if (!byDate.has(date)) {
          const base = { date, notes: [] }
          NUM_FIELDS.forEach((k) => (base[k] = 0))
          byDate.set(date, base)
        }
        const rec = byDate.get(date)
        for (const c of myCols) {
          const f = colField[c.id]
          const v = row[c.colIdx]
          if (f === 'notes') {
            const t = String(v ?? '').trim()
            if (t && t !== '[object Object]') rec.notes.push(t)
          } else {
            rec[f] += toNum(v)
          }
        }
      }
    })

    let existing = new Set()
    try {
      const [mv, old] = await Promise.all([
        db.selectAllShared('movements', { type: 'transfer' }),
        db.selectAllShared('entries'),
      ])
      existing = new Set([...(mv || []), ...(old || [])].map((e) => e.date))
    } catch {}

    const rows = []
    let empty = 0
    let dup = 0
    for (const rec of [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))) {
      const hasValue = NUM_FIELDS.some((k) => rec[k] !== 0) || rec.notes.length > 0
      if (!hasValue) { empty++; continue }
      const gross = r2(INCOME.reduce((s, k) => s + rec[k], 0))
      const base = { date: rec.date, month: rec.date.slice(0, 7), ref: '' }
      const movements = []
      if (gross > 0) {
        const t = { ...base, type: 'transfer', amount: gross, notes: rec.notes.join(' · ') }
        INCOME.forEach((k) => (t[k] = r2(rec[k])))
        movements.push(t)
      }
      for (const k of SIMPLE) if (rec[k] > 0) movements.push({ ...base, type: k, amount: r2(rec[k]), notes: 'من ملف Excel' })
      for (const k of Object.keys(EXP_BEARER)) if (rec[k] > 0) {
        movements.push({ ...base, type: 'expense', amount: r2(rec[k]), notes: 'مصروف من ملف Excel', bearer: EXP_BEARER[k], ...expenseShares(rec[k], EXP_BEARER[k]) })
      }
      if (!movements.length) { empty++; continue }
      const out = { _sums: rec, _exists: gross > 0 && existing.has(rec.date), movements }
      if (out._exists) dup++
      rows.push(out)
    }

    if (rows.length === 0) {
      setError('مفيش أيام فيها مبالغ. راجع ربط الأعمدة.')
      setStage('error')
      return
    }

    const sums = {}
    NUM_FIELDS.forEach((k) => (sums[k] = rows.reduce((s, r) => s + r._sums[k], 0)))
    setPreview({ rows, empty, dup, skippedRows, sums })
    setStage('preview')
  }

  const toInsert = preview ? preview.rows.filter((r) => !(skipExisting && r._exists)) : []

  async function confirm() {
    setStage('importing')
    try {
      const all = toInsert.flatMap((r) => r.movements)
      for (let i = 0; i < all.length; i += 400) {
        await db.insertManyShared('movements', all.slice(i, i + 400), SCOPE)
      }
      const transfers = all.filter((m) => m.type === 'transfer').length
      setImported({ transfers, others: all.length - transfers })
      await audit('import', 'movements', '', null, null, `استيراد ${all.length} حركة من ملف ${fileName}`)
      setStage('done')
      onImported?.()
    } catch (e) {
      setError('حصل خطأ أثناء الحفظ: ' + (e.message || 'حاول مرة تانية'))
      setStage('error')
    }
  }

  const sheetNames = [...new Set(columns.map((c) => c.sheet))]

  return (
    <div
      className="fixed inset-0 bg-black/60 z-30 flex items-end md:items-center justify-center"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      onClick={stage === 'pick' ? onClose : undefined}
    >
      <div
        className="w-full max-w-md bg-[rgb(16_26_21)] border border-white/10 rounded-t-3xl md:rounded-3xl p-6 overflow-y-auto"
        style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 2rem)' }}
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-extrabold text-lg">استرداد البيانات من Excel</h3>
          <button onClick={onClose} className="text-white/40 hover:text-white transition" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        {stage === 'pick' && (
          <>
            <p className="text-white/55 text-sm leading-relaxed mb-5">
              ارفع ملف Excel أو CSV. التطبيق بيقرا كل الشيتات، ويدوّر على سطر العناوين لوحده حتى لو فوقه عنوان،
              ويجمع بيانات نفس اليوم من كل الشيتات في سجل واحد.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => handleFile(e.target.files[0])}
            />
            <button
              onClick={() => inputRef.current?.click()}
              className="w-full py-4 rounded-2xl bg-primary text-emerald-950 font-display font-extrabold text-lg active:scale-[0.98] transition flex items-center justify-center gap-2"
            >
              <Upload className="w-5 h-5" />
              اختيار الملف
            </button>
            <p className="text-white/30 text-xs mt-3 text-center">بياناتك الحالية مش هتتأثر بأي حاجة</p>
          </>
        )}

        {stage === 'parsing' && (
          <div className="flex items-center justify-center gap-3 py-10 text-white/60">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="font-bold text-sm">جارٍ قراءة الملف…</span>
          </div>
        )}

        {stage === 'mapping' && (
          <>
            <p className="text-white/55 text-sm leading-relaxed mb-4">
              لقينا {sheets.length} شيت فيها تاريخ. اختار كل عمود يروح لأنهي بند، أو سيبه «تجاهل».
            </p>
            <p className="text-white/40 text-xs leading-relaxed mb-4">
              أعمدة التوزيع في نفس اليوم بتتجمع في حركة «تحويل من سامح» واحدة، مبلغها = مجموع التوزيع. رأس المال مش بيتسجل من الملف.
            </p>
            <div className="space-y-4 mb-5">
              {sheetNames.map((sn) => (
                <div key={sn} className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <p className="text-xs font-bold text-primary mb-2">شيت: {sn}</p>
                  <div className="space-y-2">
                    {columns.filter((c) => c.sheet === sn).map((c) => (
                      <div key={c.id} className="flex items-center gap-2">
                        <span className="w-28 shrink-0 text-sm font-bold text-white/80 truncate">{c.header}</span>
                        <select
                          value={colField[c.id] || ''}
                          onChange={(e) => setColField((m) => ({ ...m, [c.id]: e.target.value || undefined }))}
                          className="flex-1 min-w-0 bg-white/5 border border-white/15 rounded-xl px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-primary"
                        >
                          <option value="">— تجاهل —</option>
                          {FIELDS.map((f) => (
                            <option key={f.key} value={f.key}>{f.label}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <button
                onClick={buildPreview}
                className="flex-1 py-3.5 rounded-xl bg-primary text-emerald-950 font-display font-extrabold text-lg active:scale-[0.98] transition"
              >
                معاينة
              </button>
              <button
                onClick={onClose}
                className="px-6 py-3.5 rounded-xl bg-white/5 border border-white/10 font-bold text-white/70 active:scale-[0.98] transition"
              >
                إلغاء
              </button>
            </div>
          </>
        )}

        {stage === 'preview' && preview && (
          <>
            <div className="flex items-center gap-3 rounded-2xl bg-white/5 border border-white/10 p-4 mb-4">
              <FileSpreadsheet className="w-8 h-8 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{fileName}</p>
                <p className="text-white/50 text-xs">
                  {preview.rows.length} يوم فيه بيانات
                  {preview.empty > 0 && <> · {preview.empty} يوم فاضي اتجاهل</>}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 mb-4 space-y-1.5">
              <p className="text-white/45 text-xs font-bold mb-1">الإجماليات اللي هتتسجل (قارنها بملفك):</p>
              {FIELDS.filter((f) => f.key !== 'notes' && preview.sums[f.key] !== 0).map((f) => (
                <div key={f.key} className="flex items-center justify-between text-sm">
                  <span className="text-white/70 font-bold">{f.label}</span>
                  <span className="font-display font-black text-primary">
                    {fmt(preview.sums[f.key])} <span className="text-xs">{CURRENCY}</span>
                  </span>
                </div>
              ))}
            </div>

            {preview.dup > 0 && (
              <label className="flex items-start gap-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3 mb-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipExisting}
                  onChange={(e) => setSkipExisting(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-amber-400"
                />
                <span className="text-sm text-amber-100/90 leading-relaxed">
                  فيه {preview.dup} يوم فيه تحويل مسجّل عندك بالفعل. تجاهل الأيام دي عشان ما يحصلش تكرار.
                </span>
              </label>
            )}

            <div className="flex gap-3">
              <button
                onClick={confirm}
                disabled={toInsert.length === 0}
                className="flex-1 py-3.5 rounded-xl bg-primary text-emerald-950 font-display font-extrabold text-lg active:scale-[0.98] transition disabled:opacity-40"
              >
                استيراد {toInsert.length} يوم
              </button>
              <button
                onClick={() => setStage('mapping')}
                className="px-5 py-3.5 rounded-xl bg-white/5 border border-white/10 font-bold text-white/70 active:scale-[0.98] transition"
              >
                رجوع
              </button>
            </div>
          </>
        )}

        {stage === 'importing' && (
          <div className="flex items-center justify-center gap-3 py-10 text-white/60">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="font-bold text-sm">جارٍ الحفظ…</span>
          </div>
        )}

        {stage === 'done' && (
          <div className="text-center py-6">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 flex items-center justify-center mb-4">
              <Check className="w-7 h-7 text-emerald-400" />
            </div>
            <p className="font-display font-extrabold text-lg mb-1">تم الاستيراد بنجاح</p>
            <p className="text-white/50 text-sm mb-6">تمت إضافة {imported.transfers} تحويل و {imported.others} حركة تانية</p>
            <button
              onClick={onClose}
              className="w-full py-3.5 rounded-xl bg-primary text-emerald-950 font-display font-extrabold text-lg active:scale-[0.98] transition"
            >
              تمام
            </button>
          </div>
        )}

        {stage === 'error' && (
          <div className="text-center py-6">
            <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 flex items-center justify-center mb-4">
              <AlertTriangle className="w-7 h-7 text-rose-400" />
            </div>
            <p className="font-bold text-white/85 mb-1">مش قادرين نكمّل</p>
            <p className="text-white/50 text-sm mb-6">{error}</p>
            <div className="flex gap-3">
              <button
                onClick={() => { setError(''); setStage(columns.length ? 'mapping' : 'pick') }}
                className="flex-1 py-3.5 rounded-xl bg-white/5 border border-white/10 font-bold text-white/80 active:scale-[0.98] transition"
              >
                {columns.length ? 'رجوع للربط' : 'اختيار ملف تاني'}
              </button>
              <button
                onClick={onClose}
                className="flex-1 py-3.5 rounded-xl bg-primary text-emerald-950 font-display font-extrabold active:scale-[0.98] transition"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
