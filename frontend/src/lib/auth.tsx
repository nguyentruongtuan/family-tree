import {
  createUserWithEmailAndPassword,
  FacebookAuthProvider,
  GoogleAuthProvider,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
} from "firebase/auth"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

import { devAuthEnabled, firebaseAuth } from "@/lib/firebase"

/** Who is signed in, independent of whether it came from Firebase or the local dev login. */
export interface AuthUser {
  uid: string
  email: string | null
  displayName: string | null
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  getToken: () => Promise<string | null>
  signInWithGoogle: () => Promise<void>
  signInWithFacebook: () => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>
  resetPassword: (email: string) => Promise<void>
  devSignIn: (email: string, name: string) => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const DEV_KEY = "family-tree:dev-user"

function requireFirebase() {
  if (!firebaseAuth) throw new Error("Firebase is not configured. Set the VITE_FIREBASE_* variables.")
  return firebaseAuth
}

function readDevUser(): AuthUser | null {
  if (!devAuthEnabled) return null
  try {
    const raw = localStorage.getItem(DEV_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [devUser, setDevUser] = useState<AuthUser | null>(readDevUser)
  const [fbUser, setFbUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(Boolean(firebaseAuth))

  useEffect(() => {
    if (!firebaseAuth) return
    return onIdTokenChanged(firebaseAuth, (u) => {
      setFbUser(u ? { uid: u.uid, email: u.email, displayName: u.displayName } : null)
      setLoading(false)
    })
  }, [])

  const user = devUser ?? fbUser

  const getToken = useCallback(async () => {
    if (devUser) return `dev:${devUser.uid}:${devUser.email ?? ""}:${devUser.displayName ?? ""}`
    return (await firebaseAuth?.currentUser?.getIdToken()) ?? null
  }, [devUser])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      getToken,
      signInWithGoogle: async () => {
        await signInWithPopup(requireFirebase(), new GoogleAuthProvider())
      },
      signInWithFacebook: async () => {
        await signInWithPopup(requireFirebase(), new FacebookAuthProvider())
      },
      signInWithEmail: async (email, password) => {
        await signInWithEmailAndPassword(requireFirebase(), email, password)
      },
      signUpWithEmail: async (name, email, password) => {
        const auth = requireFirebase()
        const cred = await createUserWithEmailAndPassword(auth, email, password)
        await updateProfile(cred.user, { displayName: name })
        // Force a fresh token so the backend sees the display name on first sign-in.
        await cred.user.getIdToken(true)
      },
      resetPassword: async (email) => {
        await sendPasswordResetEmail(requireFirebase(), email)
      },
      devSignIn: (email, name) => {
        const u: AuthUser = { uid: `dev-${email.toLowerCase()}`, email: email.toLowerCase(), displayName: name }
        try {
          localStorage.setItem(DEV_KEY, JSON.stringify(u))
        } catch {
          /* storage unavailable: session-only login */
        }
        setDevUser(u)
      },
      signOut: async () => {
        try {
          localStorage.removeItem(DEV_KEY)
        } catch {
          /* ignore */
        }
        setDevUser(null)
        if (firebaseAuth) await fbSignOut(firebaseAuth)
      },
    }),
    [user, loading, getToken],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>")
  return ctx
}

/** Turn Firebase error codes into something a person can act on. */
export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? ""
  const messages: Record<string, string> = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/user-not-found": "No account found for that email.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/popup-closed-by-user": "The sign-in window was closed before finishing.",
    "auth/account-exists-with-different-credential":
      "This email is already registered with another sign-in method. Use that method instead.",
    "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
  }
  return messages[code] ?? (err instanceof Error ? err.message : "Something went wrong.")
}
