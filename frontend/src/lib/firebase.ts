import { initializeApp } from "firebase/app"
import { getAuth, type Auth } from "firebase/auth"

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId)

export const devAuthEnabled = import.meta.env.VITE_AUTH_DEV_MODE === "true"

export const firebaseAuth: Auth | null = firebaseConfigured ? getAuth(initializeApp(config)) : null
