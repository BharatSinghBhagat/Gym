import { AlertTriangle, Loader2, PhoneOff, Settings2 } from "lucide-react"
import type { ReactNode } from "react"
import { Link, Navigate, useLocation } from "react-router-dom"
import { Logo } from "@/components/shared/Logo"
import { Button } from "@/components/ui/button"
import { gymSelection } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { firebaseConfigured } from "@/lib/firebase"
import type { Role } from "@/lib/types"

export function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh place-items-center px-4">
      <div className="flex w-full max-w-md flex-col items-center text-center">{children}</div>
    </div>
  )
}

export const Spinner = () => (
  <FullScreen><Loader2 className="size-8 animate-spin text-primary" aria-label="Loading" /></FullScreen>
)

export function SetupNeeded() {
  return (
    <FullScreen>
      <Logo className="mb-8" />
      <Settings2 className="size-10 text-primary" />
      <h1 className="headline mt-4 text-3xl">Connect Firebase</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Sign-in needs your Firebase web config. Copy <code className="text-foreground">apps/web/.env.example</code> to{" "}
        <code className="text-foreground">apps/web/.env.local</code>, fill in the values, and restart the web server.
      </p>
      <Button asChild variant="outline" className="mt-6"><Link to="/">Back to website</Link></Button>
    </FullScreen>
  )
}

/**
 * Guards a section by role. The API enforces the same rules — this only routes the user sensibly.
 * Sets the gym selection synchronously so child queries send the right X-Gym-Id from their first request.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { status, me, error, gymFor, signOut, refresh } = useAuth()
  const loc = useLocation()

  if (!firebaseConfigured) return <SetupNeeded />
  if (status === "loading") return <Spinner />
  if (status === "signedOut") return <Navigate to={`/login?role=${role}&next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  if (status === "error")
    return (
      <FullScreen>
        <AlertTriangle className="size-10 text-destructive" />
        <h1 className="headline mt-4 text-3xl">Couldn't sign you in</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        <div className="mt-6 flex gap-2"><Button onClick={() => refresh()}>Try again</Button><Button variant="outline" onClick={() => signOut()}>Sign out</Button></div>
      </FullScreen>
    )

  const gym = gymFor(role)
  if (!gym) {
    if (role === "owner") return <Navigate to="/onboarding" replace />
    return (
      <FullScreen>
        <Logo className="mb-8" />
        <PhoneOff className="size-10 text-primary" />
        <h1 className="headline mt-4 text-3xl">No gym found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {me?.user?.phone
            ? <>No gym has added <b className="text-foreground">{me.user.phone}</b> yet. Ask your gym to add this number, then sign in again.</>
            : <>Members sign in with the mobile number their gym registered. Sign out and use <b className="text-foreground">phone sign-in</b> — you can link Google afterwards.</>}
        </p>
        <div className="mt-6 flex gap-2">
          <Button onClick={() => refresh()}>Check again</Button>
          <Button variant="outline" onClick={() => signOut()}>Sign out</Button>
        </div>
        {me?.gyms.some((g) => g.role === "owner") && <Button asChild variant="link" className="mt-3"><Link to="/owner">Go to owner workspace</Link></Button>}
      </FullScreen>
    )
  }
  gymSelection.set(gym.id)
  return <>{children}</>
}
