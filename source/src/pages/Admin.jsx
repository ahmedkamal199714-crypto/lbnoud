import { useEffect, useRef, useState } from 'react'
import { UserPlus, Search, Loader2, ShieldCheck, ShieldOff, DatabaseBackup, Upload, CheckCircle2, AlertTriangle, Eye } from 'lucide-react'
import { social } from '../lib/social'
import { auth } from '../lib/auth'
import { db } from '../lib/db'
import { docs } from '../lib/docs'
import { download } from '../lib/download'
import { readSpreadsheet } from '../lib/spreadsheet'
import { GROUP, VIEWER_ROLE, SCOPE, audit, COLLECTION_LABELS } from '../ledger'
import { todayStr } from '../format'

const BACKUP_COLLS = ['movements', 'entries', 'expenses', 'capital', 'audit_log']

function Card({ icon: Icon, title, children }) {
  return (
    <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-5">
      <h2 className="font-display font-extrabold text-lg mb-4 flex items-center gap-2"><Icon className="w-5 h-5 text-primary" />{title}</h2>
      {children}
    </section>
  )
}

function Partner() {
  const me = auth.getCurrentUser()
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [confirmStop, setConfirmStop] = useState(null)

  async function load() {
    setLoading(true)
    try {
      const m = await social.getGroupMembers(GROUP)
      setMembers((m || []).filter((x) => x.userId !== me?.id))
    } catch (e) {
      setMembers([])
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  async function search() {
    if (!q.trim()) return
    setBusy('search')
    setMsg('')
    try {
      const r = await social.searchUsers(q.trim())
      setResults((r || []).filter((u) => u.id !== me?.id))
    } catch (e) {
      setMsg('ماقدرناش نبحث: ' + (e?.message || ''))
    } finally {
      setBusy('')
    }
  }

  async function grant(u) {
    // One partner only: block if a different partner already has access.
    if (members.some((m) => m.role === VIEWER_ROLE && m.userId !== u.id)) {
      setMsg('فيه شريك مضاف بالفعل. أوقف وصوله الأول لو عايز تضيف غيره.')
      return
    }
    setBusy(u.id)
    setMsg('')
    try {
      if (!members.some((m) => m.userId === u.id)) await social.inviteToGroup(GROUP, u.id)
      await social.setRole(GROUP, u.id, VIEWER_ROLE)
      await audit('access', 'access', u.id, null, { role: 'مشاهدة فقط' }, `منح صلاحية المشاهدة لـ ${u.displayName || u.email || u.id}`)
      setMsg(`تم: ${u.displayName || u.email} بقى يقدر يشوف ويصدّر بس`)
      setResults(null)
      setQ('')
      await load()
    } catch (e) {
      setMsg('ماقدرناش نضيفه: ' + (e?.message || ''))
    } finally {
      setBusy('')
    }
  }

  async function stop(m) {
    setBusy(m.userId)
    setMsg('')
    try {
      await social.setRole(GROUP, m.userId, 'removed')
      await audit('access', 'access', m.userId, { role: 'مشاهدة فقط' }, { role: 'موقوف' }, `إيقاف وصول ${m.displayName || m.userId}`)
      setConfirmStop(null)
      await load()
    } catch (e) {
      setMsg('ماقدرناش نوقف الوصول: ' + (e?.message || ''))
    } finally {
      setBusy('')
    }
  }

  return (
    <Card icon={Eye} title="حساب الشريك (مشاهدة فقط، شريك واحد)">
      <p className="text-white/50 text-sm leading-relaxed mb-4">
        سامح ينشئ حسابه من شاشة الدخول (إيميل وكلمة سر أو جوجل)، وبعدين ابحث عنه هنا بالإيميل وضيفه. هيقدر يشوف كل حاجة ويصدّر، من غير إضافة أو تعديل أو حذف.
      </p>

      {loading ? (
        <div className="h-14 rounded-2xl bg-white/5 animate-pulse mb-4" />
      ) : members.length === 0 ? (
        <p className="text-white/40 text-sm mb-4">لسه مفيش شريك مضاف</p>
      ) : (
        <div className="space-y-2 mb-4">
          {members.map((m) => {
            const active = m.role === VIEWER_ROLE
            return (
              <div key={m.userId} className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm truncate">{m.displayName || m.userId}</p>
                  <p className={`text-xs font-bold ${active ? 'text-emerald-300' : 'text-white/40'}`}>
                    {active ? 'مشاهدة فقط' : m.role === 'removed' ? 'موقوف' : m.role}
                  </p>
                </div>
                {active ? (
                  confirmStop === m.userId ? (
                    <div className="flex gap-1">
                      <button onClick={() => stop(m)} disabled={busy === m.userId} className="px-3 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold">
                        {busy === m.userId ? '…' : 'تأكيد الإيقاف'}
                      </button>
                      <button onClick={() => setConfirmStop(null)} className="px-3 py-2 rounded-xl bg-white/10 text-white/70 text-xs font-bold">إلغاء</button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmStop(m.userId)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white/70 hover:text-rose-300">
                      <ShieldOff className="w-4 h-4" />إيقاف الوصول
                    </button>
                  )
                ) : (
                  <button onClick={() => grant({ id: m.userId, displayName: m.displayName })} disabled={busy === m.userId} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/15 border border-primary/30 text-xs font-bold text-primary">
                    <ShieldCheck className="w-4 h-4" />إعادة الوصول
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && search()}
          placeholder="إيميل الشريك"
          className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-primary/60 transition"
        />
        <button onClick={search} disabled={busy === 'search'} className="px-4 rounded-xl bg-white/10 text-white font-bold flex items-center gap-2 disabled:opacity-50">
          {busy === 'search' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        </button>
      </div>
      {results && (
        <div className="mt-3 space-y-2">
          {results.length === 0 ? (
            <p className="text-white/45 text-sm">مالقيناش حد بالإيميل ده. اتأكد إن سامح سجّل دخول في التطبيق مرة الأول.</p>
          ) : results.map((u) => (
            <div key={u.id} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold truncate">{u.displayName || u.email}</p>
                <p className="text-xs text-white/40 truncate">{u.email}</p>
              </div>
              <button onClick={() => grant(u)} disabled={busy === u.id} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-emerald-950 text-xs font-bold disabled:opacity-50">
                {busy === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}إضافة كشريك
              </button>
            </div>
          ))}
        </div>
      )}
      {msg && <p className="text-sm font-bold text-amber-200 mt-3">{msg}</p>}
    </Card>
  )
}

function Backup() {
  const [busy, setBusy] = useState('')
  const [report, setReport] = useState(null)
  const [err, setErr] = useState('')
  const inputRef = useRef(null)
  const [plan, setPlan] = useState(null)
  const [restoreDone, setRestoreDone] = useState(null)

  async function makeBackup() {
    setBusy('backup')
    setErr('')
    setReport(null)
    try {
      const sheets = []
      const checks = []
      for (const c of BACKUP_COLLS) {
        const [rows, count] = await Promise.all([db.selectAllShared(c), db.countShared(c)])
        checks.push({ c, rows: rows.length, count: Number(count) || 0 })
        sheets.push({
          name: c,
          columns: [
            { header: 'id', key: 'id' }, { header: 'date', key: 'date' }, { header: 'amount', key: 'amount' },
            { header: 'type', key: 'type' }, { header: 'json', key: 'json' },
          ],
          rows: rows.map((r) => {
            const data = {}
            for (const [k, v] of Object.entries(r)) if (k !== 'id' && k !== 'createdAt' && k !== 'updatedAt' && !k.startsWith('_')) data[k] = v
            return { id: r.id, date: r.date || '', amount: r.amount ?? r.total ?? '', type: r.type || r.part || r.action || '', json: JSON.stringify(data) }
          }),
        })
      }
      const file = await docs.xlsx({ sheets })
      await download.saveFile(file, `نسخة-احتياطية-لبنود-${todayStr()}.xlsx`)
      await audit('backup', '', '', null, null, `نسخة احتياطية كاملة: ${checks.map((x) => `${COLLECTION_LABELS[x.c]} ${x.rows}`).join('، ')}`)
      setReport(checks)
    } catch (e) {
      setErr('حصل خطأ أثناء عمل النسخة: ' + (e?.message || ''))
    } finally {
      setBusy('')
    }
  }

  async function pickRestore(file) {
    if (!file) return
    setBusy('read')
    setErr('')
    setPlan(null)
    setRestoreDone(null)
    try {
      const out = []
      for (const c of BACKUP_COLLS) {
        let res
        try { res = await readSpreadsheet(file, { sheet: c }) } catch { continue }
        if (res.sheet && res.sheet !== c) continue
        const parsed = (res.rows || []).map((r) => {
          try { return { id: String(r.id || '').trim(), data: JSON.parse(r.json || '{}') } } catch { return null }
        }).filter((x) => x && x.id)
        const existing = await db.selectAllShared(c)
        const ids = new Set(existing.map((r) => r.id))
        out.push({ c, inFile: parsed.length, missing: parsed.filter((x) => !ids.has(x.id)) })
      }
      if (out.length === 0) throw new Error('الملف مش نسخة احتياطية من التطبيق ده')
      setPlan(out)
    } catch (e) {
      setErr(e?.message || 'ماقدرناش نقرا الملف')
    } finally {
      setBusy('')
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function runRestore() {
    setBusy('restore')
    setErr('')
    try {
      const doneList = []
      for (const p of plan) {
        if (!p.missing.length) continue
        for (let i = 0; i < p.missing.length; i += 400) {
          const chunk = p.missing.slice(i, i + 400).map((x) => ({ ...x.data, id: x.id }))
          await db.insertManyShared(p.c, chunk, { ...SCOPE, idField: 'id' })
        }
        doneList.push({ c: p.c, n: p.missing.length })
        await audit('restore', p.c, '', null, null, `استعادة ${p.missing.length} سجل ناقص من نسخة احتياطية`)
      }
      setRestoreDone(doneList)
      setPlan(null)
    } catch (e) {
      setErr('حصل خطأ أثناء الاستعادة: ' + (e?.message || ''))
    } finally {
      setBusy('')
    }
  }

  const totalMissing = plan ? plan.reduce((s, p) => s + p.missing.length, 0) : 0

  return (
    <Card icon={DatabaseBackup} title="النسخ الاحتياطي والاستعادة">
      <p className="text-white/50 text-sm leading-relaxed mb-4">
        النسخة ملف Excel واحد فيه كل الحركات ورأس المال والسجلات القديمة وسجل التدقيق بمعرّفاتها. بعد ما تتعمل بنقارن عدد الصفوف في الملف بعدد السجلات في قاعدة البيانات.
      </p>
      <button onClick={makeBackup} disabled={!!busy} className="w-full py-3.5 rounded-xl bg-primary text-emerald-950 font-display font-extrabold active:scale-[0.98] transition disabled:opacity-50 flex items-center justify-center gap-2">
        {busy === 'backup' ? <Loader2 className="w-5 h-5 animate-spin" /> : <DatabaseBackup className="w-5 h-5" />}
        {busy === 'backup' ? 'جارٍ عمل النسخة…' : 'نسخة احتياطية كاملة'}
      </button>

      {report && (
        <div className="mt-3 rounded-2xl bg-white/5 border border-white/10 p-3 space-y-1.5">
          {report.map((x) => (
            <div key={x.c} className="flex items-center justify-between text-sm">
              <span className="text-white/70 font-bold">{COLLECTION_LABELS[x.c]}</span>
              <span className={`flex items-center gap-1.5 font-bold ${x.rows === x.count ? 'text-emerald-300' : 'text-rose-300'}`}>
                {x.rows === x.count ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                {x.rows} / {x.count}
              </span>
            </div>
          ))}
          <p className={`text-xs font-bold pt-1 ${report.every((x) => x.rows === x.count) ? 'text-emerald-300' : 'text-rose-300'}`}>
            {report.every((x) => x.rows === x.count) ? 'النسخة مطابقة لقاعدة البيانات' : 'فيه اختلاف — اعمل النسخة تاني'}
          </p>
        </div>
      )}

      <div className="border-t border-white/10 mt-5 pt-5">
        <p className="text-white/50 text-sm mb-3">الاستعادة بترجّع أي سجل ناقص بنفس معرّفه، ومبتكررش ولا بتغيّر أي سجل موجود.</p>
        <input ref={inputRef} type="file" accept=".xlsx" className="hidden" onChange={(e) => pickRestore(e.target.files[0])} />
        <button onClick={() => inputRef.current?.click()} disabled={!!busy} className="w-full py-3 rounded-xl bg-white/5 border border-white/10 font-bold text-white/80 hover:bg-white/10 transition disabled:opacity-50 flex items-center justify-center gap-2">
          {busy === 'read' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          استعادة من نسخة احتياطية
        </button>
        {plan && (
          <div className="mt-3 rounded-2xl bg-white/5 border border-white/10 p-3 space-y-1.5">
            {plan.map((p) => (
              <div key={p.c} className="flex items-center justify-between text-sm">
                <span className="text-white/70 font-bold">{COLLECTION_LABELS[p.c]}</span>
                <span className="text-white/60 font-bold">{p.inFile} في الملف · <span className={p.missing.length ? 'text-amber-300' : 'text-emerald-300'}>{p.missing.length} ناقص</span></span>
              </div>
            ))}
            {totalMissing === 0 ? (
              <p className="text-emerald-300 text-xs font-bold pt-1">كل السجلات اللي في الملف موجودة — مفيش حاجة تترجّع</p>
            ) : (
              <button onClick={runRestore} disabled={!!busy} className="w-full mt-2 py-3 rounded-xl bg-amber-400 text-amber-950 font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {busy === 'restore' && <Loader2 className="w-4 h-4 animate-spin" />}
                رجّع {totalMissing} سجل ناقص
              </button>
            )}
          </div>
        )}
        {restoreDone && (
          <p className="text-emerald-300 text-sm font-bold mt-3">
            {restoreDone.length ? 'اترجع: ' + restoreDone.map((d) => `${COLLECTION_LABELS[d.c]} ${d.n}`).join('، ') : 'مفيش حاجة اترجعت'}
          </p>
        )}
      </div>
      {err && <p className="text-rose-400 text-sm font-bold mt-3">{err}</p>}
    </Card>
  )
}

export default function Admin() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto w-full px-4 md:px-8 py-5 pb-28 md:pb-10 space-y-5">
        <h1 className="font-display font-black text-2xl">الإدارة</h1>
        <Partner />
        <Backup />
      </div>
    </div>
  )
}
