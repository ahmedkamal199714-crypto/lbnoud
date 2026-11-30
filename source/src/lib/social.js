// social — group membership / roles, backed by Firestore lb_access + lb_users.
// Same API the app was built against (social.getMyRole / getGroupMembers /
// searchUsers / inviteToGroup / setRole).
import { collection, doc, getDoc, getDocs, setDoc, query, where } from 'firebase/firestore'
import { fbDb } from './firebase'
import { auth } from './auth'

export const social = {
  // The current signed-in user's role in the group: 'owner' | 'viewer' | 'removed' | null
  async getMyRole(group) {
    const u = auth.getCurrentUser()
    if (!u) return null
    if (auth.isAppOwner()) return 'owner'
    const d = await getDoc(doc(fbDb, 'lb_access', u.id))
    if (!d.exists()) return null
    return d.data().role || null
  },

  // Everyone with an access record, as [{ userId, email, displayName, role }]
  async getGroupMembers(group) {
    const snap = await getDocs(collection(fbDb, 'lb_access'))
    return snap.docs.map((d) => ({
      userId: d.id,
      email: d.data().email || d.id,
      displayName: d.data().displayName || d.data().email || d.id,
      role: d.data().role || '',
    }))
  },

  // Find people who signed in to the app, by email.
  async searchUsers(q) {
    const needle = String(q || '').trim().toLowerCase()
    if (!needle) return []
    const snap = await getDocs(query(collection(fbDb, 'lb_users'), where('email', '==', needle)))
    return snap.docs.map((d) => ({
      id: d.id,
      email: d.data().email || d.id,
      displayName: d.data().displayName || d.data().email || d.id,
    }))
  },

  // Membership is implicit once a role is set — kept for API compatibility.
  async inviteToGroup(group, userId) {
    return true
  },

  async setRole(group, userId, role) {
    const id = String(userId || '').toLowerCase()
    if (!id) throw new Error('userId required')
    await setDoc(doc(fbDb, 'lb_access', id), { email: id, role }, { merge: true })
    return true
  },
}
