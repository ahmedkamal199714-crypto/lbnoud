// Auth — same API shape the app was built against (auth.signIn / getCurrentUser /
// onAuthChange / isAppOwner), backed by Firebase Google sign-in.
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut as fbSignOut } from 'firebase/auth'
import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import { fbAuth, fbDb, OWNER_EMAIL } from './firebase'

const listeners = new Set()
let currentUser = null
let resolved = false

function toUser(u) {
  if (!u) return null
  return {
    id: (u.email || u.uid || '').toLowerCase(),
    email: u.email || '',
    displayName: u.displayName || u.email || '',
    avatarUrl: u.photoURL || '',
  }
}

function notify(u) {
  for (const fn of listeners) {
    try { fn(u) } catch (e) { console.error('[auth] listener error', e) }
  }
}

onAuthStateChanged(fbAuth, (u) => {
  currentUser = toUser(u)
  resolved = true
  // Register the sign-in so the owner can find partners by email (best effort).
  if (currentUser && currentUser.email) {
    setDoc(doc(fbDb, 'lb_users', currentUser.id), {
      email: currentUser.email,
      displayName: currentUser.displayName,
      lastSeen: new Date().toISOString(),
    }, { merge: true }).catch(() => {})
  }
  notify(currentUser)
})

export const auth = {
  async signIn() {
    const provider = new GoogleAuthProvider()
    try {
      const cred = await signInWithPopup(fbAuth, provider)
      return toUser(cred.user)
    } catch (e) {
      // Popup blocked or closed in a way that redirect handles better.
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
        await signInWithRedirect(fbAuth, provider)
        return null
      }
      if (e && e.code === 'auth/popup-closed-by-user') return null
      throw e
    }
  },

  async signOut() {
    await fbSignOut(fbAuth)
  },

  getCurrentUser() {
    return currentUser
  },

  isAppOwner() {
    return !!currentUser && currentUser.email.toLowerCase() === OWNER_EMAIL.toLowerCase()
  },

  onAuthChange(fn) {
    listeners.add(fn)
    // If auth already resolved, deliver the current value on the next tick.
    if (resolved) setTimeout(() => { try { fn(currentUser) } catch { /* ignore */ } }, 0)
    return () => listeners.delete(fn)
  },
}
