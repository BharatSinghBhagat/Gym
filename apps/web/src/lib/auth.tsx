import { useQueryClient } from "@tanstack/react-query"
import { onAuthStateChanged, signOut as fbSignOut, type User as FbUser } from "firebase/auth"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { api, ApiError, gymSelection } from "./api"
import { firebaseAuth, firebaseConfigured } from "./firebase"
import type { Me, Role } from "./types"

type Status = "loading" | "signedOut" | "signedIn" | "error"

interface AuthState {
  status: Status
  firebaseUser: FbUser | null
  me: Me | null
  error?: string
  /** Re-run POST /auth/complete (e.g. after creating a gym). */
  refresh: () => Promise<Me | null>
  signOut: () => Promise<void>
  gymFor: (role: Role) => Me["gyms"][number] | undefined
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(firebaseConfigured ? "loading" : "signedOut")
  const [firebaseUser, setFirebaseUser] = useState<FbUser | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<string>()
  const qc = useQueryClient()

  const complete = useCallback(async () => {
    try {
      const m = await api<Me>("/auth/complete", { method: "POST", json: {} })
      setMe(m)
      setStatus("signedIn")
      setError(undefined)
      // keep a valid gym selection
      const sel = gymSelection.get()
      if (!m.gyms.some((g) => g.id === sel)) gymSelection.set(m.gyms.find((g) => g.role === "owner")?.id ?? m.gyms[0]?.id)
      return m
    } catch (e) {
      setStatus("error")
      setError(e instanceof ApiError ? e.message : "Sign-in failed")
      return null
    }
  }, [])

  useEffect(() => {
    if (!firebaseConfigured) return
    return onAuthStateChanged(firebaseAuth(), async (u) => {
      setFirebaseUser(u)
      if (!u) {
        setMe(null)
        setStatus("signedOut")
        return
      }
      setStatus("loading")
      // Run the full sign-up/linking step once per browser session; later page loads just read GET /me.
      const key = `forge-completed:${u.uid}`
      let done = false
      try { done = sessionStorage.getItem(key) === "1" } catch { /* storage unavailable */ }
      if (done) {
        try {
          const m = await api<Me>("/me")
          if (m.user) {
            setMe(m)
            setStatus("signedIn")
            const sel = gymSelection.get()
            if (!m.gyms.some((g) => g.id === sel)) gymSelection.set(m.gyms.find((g) => g.role === "owner")?.id ?? m.gyms[0]?.id)
            return
          }
        } catch { /* fall through to complete() */ }
      }
      const m = await complete()
      if (m) try { sessionStorage.setItem(key, "1") } catch { /* ignore */ }
    })
  }, [complete])

  const signOut = useCallback(async () => {
    if (firebaseConfigured) await fbSignOut(firebaseAuth())
    gymSelection.set(undefined)
    qc.clear()
  }, [qc])

  const value = useMemo<AuthState>(
    () => ({
      status, firebaseUser, me, error, signOut,
      refresh: complete,
      gymFor: (role) => {
        const sel = gymSelection.get()
        const mine = me?.gyms.filter((g) => g.role === role) ?? []
        return mine.find((g) => g.id === sel) ?? mine[0]
      },
    }),
    [status, firebaseUser, me, error, signOut, complete],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error("useAuth must be used inside AuthProvider")
  return c
}
