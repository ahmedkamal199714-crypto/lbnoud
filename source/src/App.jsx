import { useState, useEffect, useCallback } from 'react'
import { HashRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom'
import { auth } from './lib/auth'
import { db } from './lib/db'
import { social } from './lib/social'
import { Coins, Home as HomeIcon, ArrowLeftRight, BookOpenText, BarChart3, LogIn, UserCircle2, Landmark, History, Settings, Eye, Loader2, RefreshCw } from 'lucide-react'
import Home from './pages/Home'
import Movements from './pages/Movements'
import Statement from './pages/Statement'
import Sameh from './pages/Sameh'
import { maybeAutoBackup } from './lib/backup'
import Reports from './pages/Reports'
import Capital from './pages/Capital'
import Audit from './pages/Audit'
import Admin from './pages/Admin'
import { AccessContext } from './hooks/useAccess'
import { LedgerDataProvider } from './hooks/LedgerData'
import { GROUP, VIEWER_ROLE, SCOPE } from './ledger'

const TABS = [
  { to: '/', label: 'الرئيسية', icon: HomeIcon },
  { to: '/movements', label: 'الحركات', icon: ArrowLeftRight },
  { to: '/statement', label: 'كشف الحساب', icon: BookOpenText },
  { to: '/reports', label: 'التقارير', icon: BarChart3 },
  { to: '/capital', label: 'رأس المال', icon: Landmark },
]

function Logo({ size = 'w-24 h-24', icon = 'w-12 h-12' }) {
  return (
    <div className={`${size} mx-auto rounded-3xl bg-gradient-to-br from-primary to-yellow-600 flex items-center justify-center shadow-lg shadow-primary/20 rotate-3 mb-6`}>
      <Coins className={`${icon} text-emerald-950`} strokeWidth={2.2} />
    </div>
  )
}

function Welcome() {
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState(null) // null | 'login' | 'signup'
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  async function submit() {
    if (!email.trim() || !pw) return
    setBusy(true); setErr('')
    try { await auth.signInEmail(mode, email, pw) } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const inp = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-primary/60 transition'
  return (
    <div dir="rtl" className="h-full overflow-y-auto flex items-center justify-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom,0px)]">
      <div className="absolute inset-0 bg-gradient-to-b from-emerald-900/40 via-transparent to-transparent pointer-events-none" />
      <div className="relative text-center px-6 max-w-md w-full">
        <Logo />
        <h1 className="font-display text-4xl font-black text-white mb-2">حساب المحل</h1>
        <p className="text-emerald-100/70 leading-relaxed mb-8">
          سجّل تحويلات سامح اليومية ووزّعها بإيدك على دخل أحمد ودخل سامح وإيجار المحل والمبلغ الخاص،
          مع السحوبات والمصروفات والأرصدة المستحقة وكشف حساب كامل.
        </p>
        <button
          onClick={async () => { setBusy(true); await auth.signIn(); setBusy(false) }}
          disabled={busy}
          className="w-full py-4 rounded-2xl bg-primary text-emerald-950 font-display font-extrabold text-lg shadow-lg shadow-primary/25 active:scale-[0.98] transition disabled:opacity-60 flex items-center justify-center gap-2"
        >
          <LogIn className="w-5 h-5" />
          {busy ? 'جارٍ الفتح…' : 'تسجيل الدخول للبدء'}
        </button>
        {!mode ? (
          <div className="flex gap-3 mt-3">
            <button onClick={() => setMode('signup')} className="flex-1 py-3 rounded-2xl bg-white/5 border border-white/10 font-bold text-white/80">إنشاء حساب</button>
            <button onClick={() => setMode('login')} className="flex-1 py-3 rounded-2xl bg-white/5 border border-white/10 font-bold text-white/80">دخول بالإيميل</button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-right">
            <p className="text-white/70 font-bold text-sm">{mode === 'signup' ? 'إنشاء حساب جديد' : 'دخول بالإيميل'}</p>
            <input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="الإيميل" className={inp} />
            <input dir="ltr" type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="كلمة السر" className={inp} />
            {err && <p className="text-sm font-bold text-amber-200">{err}</p>}
            <button onClick={submit} disabled={busy} className="w-full py-3 rounded-2xl bg-white/10 font-bold text-white disabled:opacity-60">
              {busy ? '…' : mode === 'signup' ? 'إنشاء الحساب' : 'دخول'}
            </button>
            <button onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setErr('') }} className="w-full text-white/50 text-sm">
              {mode === 'signup' ? 'عندي حساب، تسجيل الدخول' : 'مفيش حساب؟ إنشاء حساب'}
            </button>
          </div>
        )}
        <p className="text-emerald-100/40 text-sm mt-4">بعد التسجيل، صاحب الحساب لازم يوافق عليك من صفحة الإدارة</p>
      </div>
    </div>
  )
}

function NoAccess({ user, onRetry, checking }) {
  return (
    <div dir="rtl" className="h-full overflow-y-auto flex items-center justify-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom,0px)]">
      <div className="relative text-center px-6 max-w-md">
        <Logo size="w-20 h-20" icon="w-10 h-10" />
        <h1 className="font-display text-2xl font-black text-white mb-2">مستنيين صاحب الحساب يضيفك</h1>
        <p className="text-emerald-100/60 leading-relaxed mb-2">
          إنت مسجّل دخول باسم <span className="text-white font-bold">{user.email || user.displayName}</span>.
        </p>
        <p className="text-emerald-100/50 text-sm leading-relaxed mb-8">
          ابعت الإيميل ده لأحمد يضيفك من شاشة الإدارة، وبعدها اضغط «تحديث».
        </p>
        <div className="flex gap-3">
          <button onClick={onRetry} disabled={checking} className="flex-1 py-3.5 rounded-2xl bg-primary text-emerald-950 font-display font-extrabold flex items-center justify-center gap-2 disabled:opacity-60">
            {checking ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-5 h-5" />}تحديث
          </button>
          <button onClick={() => auth.signIn()} className="px-5 py-3.5 rounded-2xl bg-white/5 border border-white/10 font-bold text-white/75">الحساب</button>
        </div>
      </div>
    </div>
  )
}

// Last confirmed access on this device — shown instantly, then re-checked in the background.
// (Display only: the server still decides what each account can read or write.)
const ACCESS_KEY = (u) => `lbnoud-access-v1:${u?.id || ''}`
function cachedAccess(u) {
  try {
    const a = JSON.parse(localStorage.getItem(ACCESS_KEY(u)) || 'null')
    return a && (a.status === 'owner' || a.status === 'viewer') ? a : null
  } catch { return null }
}
function saveAccess(u, a) {
  try {
    if (a.status === 'owner' || a.status === 'viewer') localStorage.setItem(ACCESS_KEY(u), JSON.stringify(a))
    else localStorage.removeItem(ACCESS_KEY(u))
  } catch { /* ignore */ }
}

export default function App() {
  const [user, setUser] = useState(auth.getCurrentUser())
  const [access, setAccessState] = useState(() => (user && cachedAccess(user)) || { status: 'loading', canEdit: false, isOwner: false })
  const setAccess = useCallback((a) => { setAccessState(a); if (user) saveAccess(user, a) }, [user])
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    const unsub = auth.onAuthChange((u) => setUser(u))
    return unsub
  }, [])

  const resolve = useCallback(async () => {
    if (!user) return
    setChecking(true)
    try {
      if (auth.isAppOwner()) {
        setAccess({ status: 'owner', canEdit: true, isOwner: true })
        // Make sure the shared space exists (idempotent).
        db.upsertShared('ledger_meta', { name: 'لبنود' }, 'main', SCOPE).catch(() => {})
        return
      }
      let role = null
      try { role = await social.getMyRole(GROUP) } catch {
        // Network hiccup: keep the last confirmed access instead of locking the person out.
        if (cachedAccess(user)) return
        role = null
      }
      if (role === 'admin' || role === 'owner') setAccess({ status: 'owner', canEdit: true, isOwner: false })
      else if (role === VIEWER_ROLE) setAccess({ status: 'viewer', canEdit: false, isOwner: false })
      else setAccess({ status: 'none', canEdit: false, isOwner: false })
    } finally {
      setChecking(false)
    }
  }, [user, setAccess])

  useEffect(() => {
    const cached = user && cachedAccess(user)
    setAccessState(cached || { status: 'loading', canEdit: false, isOwner: false })
    resolve()
  }, [resolve])

  useEffect(() => {
    if (!access.canEdit) return
    const t = setTimeout(() => { maybeAutoBackup() }, 8000)
    return () => clearTimeout(t)
  }, [access.canEdit])

  if (!user) return <Welcome />
  if (access.status === 'loading') {
    return (
      <div className="h-full flex items-center justify-center text-white/50">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    )
  }
  if (access.status === 'none') return <NoAccess user={user} onRetry={resolve} checking={checking} />

  const extra = [
    { to: '/audit', label: 'سجل التدقيق', icon: History },
    ...(access.canEdit ? [{ to: '/admin', label: 'الإدارة', icon: Settings }] : []),
  ]

  return (
    <AccessContext.Provider value={access}>
      <LedgerDataProvider>
      <HashRouter>
        <div dir="rtl" className="h-full flex bg-[rgb(var(--color-bg))] text-white">
          {/* Desktop sidebar */}
          <aside className="hidden md:flex md:w-60 shrink-0 flex-col border-l border-white/10 p-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-yellow-600 flex items-center justify-center">
                <Coins className="w-5 h-5 text-emerald-950" />
              </div>
              <span className="font-display font-black text-xl">حساب المحل</span>
            </div>
            <nav className="flex flex-col gap-1">
              {[...TABS, ...extra].map(({ to, label, icon: Icon }, i) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition ${i === TABS.length ? 'mt-4' : ''} ${
                      isActive ? 'bg-primary/15 text-primary' : 'text-white/60 hover:bg-white/5 hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" />
                  {label}
                </NavLink>
              ))}
            </nav>
            {access.status === 'viewer' && (
              <p className="mt-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 text-xs font-bold text-white/55">
                <Eye className="w-4 h-4" />مشاهدة فقط
              </p>
            )}
            <button
              onClick={() => auth.signIn()}
              className="mt-auto flex items-center gap-2 px-4 py-3 rounded-xl text-white/50 hover:bg-white/5 hover:text-white transition"
            >
              <UserCircle2 className="w-5 h-5" />
              <span className="truncate text-sm">{user.email || 'الحساب'}</span>
            </button>
          </aside>

          {/* Main column */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Mobile header */}
            <header className="md:hidden shrink-0 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 border-b border-white/5 bg-[rgb(var(--color-bg))]/90 backdrop-blur z-20">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-yellow-600 flex items-center justify-center shrink-0">
                  <Coins className="w-4 h-4 text-emerald-950" />
                </div>
                <span className="font-display font-black text-lg truncate">حساب المحل</span>
                {access.status === 'viewer' && (
                  <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-white/60"><Eye className="w-3 h-3" />مشاهدة</span>
                )}
              </div>
              <div className="flex items-center">
                {extra.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} aria-label={label} className={({ isActive }) => `p-2.5 rounded-xl ${isActive ? 'text-primary' : 'text-white/50 active:text-white'}`}>
                    <Icon className="w-5 h-5" />
                  </NavLink>
                ))}
                <button onClick={() => auth.signIn()} className="text-white/50 active:text-white p-2.5" aria-label="الحساب">
                  <UserCircle2 className="w-6 h-6" />
                </button>
              </div>
            </header>

            <main className="flex-1 min-h-0">
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/movements" element={<Movements />} />
                <Route path="/statement" element={<Statement />} />
                <Route path="/sameh" element={<Sameh />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/capital" element={<Capital />} />
                <Route path="/audit" element={<Audit />} />
                <Route path="/admin" element={access.canEdit ? <Admin /> : <Navigate to="/" replace />} />
                <Route path="/history" element={<Navigate to="/movements" replace />} />
                <Route path="/expenses" element={<Navigate to="/movements" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>

            {/* Mobile bottom tab bar */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 z-20 bg-[rgb(13_22_18)]/95 backdrop-blur border-t border-white/10 pb-[env(safe-area-inset-bottom,0px)]">
              <div className="flex">
                {TABS.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                      `flex-1 flex flex-col items-center gap-1 py-2.5 min-h-[56px] transition ${isActive ? 'text-primary' : 'text-white/40'}`
                    }
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px] font-bold">{label}</span>
                  </NavLink>
                ))}
              </div>
            </nav>
          </div>
        </div>
      </HashRouter>
      </LedgerDataProvider>
    </AccessContext.Provider>
  )
}
