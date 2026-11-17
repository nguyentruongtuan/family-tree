import { useState, type FormEvent } from "react"
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { Brand } from "@/components/AppLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { authErrorMessage, useAuth } from "@/lib/auth"
import { devAuthEnabled, firebaseConfigured } from "@/lib/firebase"

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path
        fill="#1877F2"
        d="M24 12a12 12 0 1 0-13.9 11.9v-8.4h-3V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12Z"
      />
    </svg>
  )
}

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? "/"

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (auth.user) return <Navigate to={from} replace />

  const run = async (fn: () => Promise<void> | void) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      navigate(from, { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!firebaseConfigured && devAuthEnabled) {
      run(() => auth.devSignIn(email, name || email.split("@")[0]))
      return
    }
    run(() => (mode === "signup" ? auth.signUpWithEmail(name, email, password) : auth.signInWithEmail(email, password)))
  }

  const forgot = async () => {
    if (!email) {
      setError("Enter your email first, then click “Forgot password”.")
      return
    }
    try {
      await auth.resetPassword(email)
      toast.success("Password reset email sent")
    } catch (err) {
      setError(authErrorMessage(err))
    }
  }

  const signup = mode === "signup"
  const devOnly = !firebaseConfigured && devAuthEnabled

  return (
    <div className="grid min-h-svh place-items-center bg-muted/40 p-4">
      <div className="grid w-full max-w-sm gap-6">
        <div className="justify-self-center">
          <Brand />
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">{signup ? "Create your account" : "Welcome back"}</CardTitle>
            <CardDescription>
              {signup ? "Start building your family tree" : "Sign in to see your family trees"}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {!firebaseConfigured && !devAuthEnabled && (
              <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                Firebase isn't configured. Copy <code>frontend/.env.example</code> to <code>.env</code> and fill in the
                VITE_FIREBASE_* values.
              </p>
            )}
            {devOnly ? (
              <p className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                Dev sign-in: Firebase isn't configured, so any email signs you in locally. Never enable this in
                production.
              </p>
            ) : (
              <div className="grid gap-2">
                <Button variant="outline" disabled={busy || !firebaseConfigured} onClick={() => run(auth.signInWithGoogle)}>
                  <GoogleIcon /> Continue with Google
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || !firebaseConfigured}
                  onClick={() => run(auth.signInWithFacebook)}
                >
                  <FacebookIcon /> Continue with Facebook
                </Button>
              </div>
            )}
            {!devOnly && (
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <Separator className="flex-1" /> or with email <Separator className="flex-1" />
              </div>
            )}
            <form onSubmit={submit} className="grid gap-3">
              {(signup || devOnly) && (
                <div className="grid gap-1.5">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" required={signup} value={name} onChange={(e) => setName(e.target.value)} />
                </div>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {!devOnly && (
                <div className="grid gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    {!signup && (
                      <button type="button" onClick={forgot} className="text-xs text-muted-foreground underline">
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <Input
                    id="password"
                    type="password"
                    autoComplete={signup ? "new-password" : "current-password"}
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={busy || (!firebaseConfigured && !devAuthEnabled)}>
                {busy ? "Please wait…" : signup ? "Sign up" : "Sign in"}
              </Button>
            </form>
            <p className="text-center text-sm text-muted-foreground">
              {signup ? "Already have an account? " : "New here? "}
              <Link to={signup ? "/login" : "/signup"} state={location.state} className="text-foreground underline">
                {signup ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
