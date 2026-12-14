import { initializeApp, type FirebaseApp } from "firebase/app"
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth"

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

/** False until apps/web/.env.local has the Firebase web config. */
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId)

let app: FirebaseApp | undefined
let auth: Auth | undefined
/** Set only when running against the Firebase Auth emulator (local dev / demo). */
export let authEmulatorUrl: string | undefined
if (firebaseConfigured) {
  app = initializeApp(config)
  auth = getAuth(app)
  auth.languageCode = "en"
  // Local development only: point at the Firebase Auth emulator (firebase emulators:start --only auth)
  // "same-origin" = the emulator is proxied through this site (demo mode via a public tunnel).
  const emulator = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST as string | undefined
  if (emulator) {
    authEmulatorUrl = emulator === "same-origin" ? window.location.origin : `http://${emulator}`
    connectAuthEmulator(auth, authEmulatorUrl, { disableWarnings: true })
  }
}

export function firebaseAuth(): Auth {
  if (!auth) throw new Error("Firebase is not configured — add VITE_FIREBASE_* to apps/web/.env.local")
  return auth
}
