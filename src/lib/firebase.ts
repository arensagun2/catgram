import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectStorageEmulator, getStorage } from 'firebase/storage'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'

const firebaseConfig = {
  apiKey: 'AIzaSyCtPALas-SHVy-8n_hDjvvMG-ZBF52I-H8',
  authDomain: 'catgram-ae236.firebaseapp.com',
  projectId: 'catgram-ae236',
  storageBucket: 'catgram-ae236.firebasestorage.app',
  messagingSenderId: '932324601030',
  appId: '1:932324601030:web:0b1d016c560da075ebfbc7',
  measurementId: 'G-TJYQMJCKEJ',
}

export const app = initializeApp(firebaseConfig)

// App Check protects the Gemini moderation quota from abuse. Put
// VITE_RECAPTCHA_ENTERPRISE_KEY=<site key> in a .env.local file to turn it on.
const recaptchaKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_KEY as string | undefined
if (recaptchaKey) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(recaptchaKey),
    isTokenAutoRefreshEnabled: true,
  })
}

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export const db = getFirestore(app)
export const storage = getStorage(app)

// Local development against the Firebase emulators:
//   npx firebase emulators:start   and   VITE_USE_EMULATORS=true npm run dev
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
}
