// Firebase init — project daftar-aldakhl (Ahmed's Google account).
// Same project as his other sites; this app's collections are prefixed lb_.
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

export const firebaseConfig = {
  apiKey: 'AIzaSyASIyEelb2OiPtUVgpFGddzILLp5BuSr4Q',
  authDomain: 'daftar-aldakhl.firebaseapp.com',
  projectId: 'daftar-aldakhl',
  storageBucket: 'daftar-aldakhl.firebasestorage.app',
  messagingSenderId: '483790936014',
  appId: '1:483790936014:web:2887e8a8bbd9ae9c7e7d9f',
}

export const OWNER_EMAIL = 'ahmedkamal199714@gmail.com'

export const fbApp = initializeApp(firebaseConfig)
export const fbAuth = getAuth(fbApp)
export const fbDb = getFirestore(fbApp)

// Every collection this app uses lives under this prefix.
export const LB = 'lb_'
