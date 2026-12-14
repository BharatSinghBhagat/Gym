import { KeyRound, Loader2, PartyPopper } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom"
import { FullScreen, SetupNeeded, Spinner } from "@/components/app/RequireRole"
import { Logo } from "@/components/shared/Logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ApiError, gymSelection } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { firebaseConfigured } from "@/lib/firebase"
import { useClaimInvite } from "@/lib/queries"

/** Code box used here and on the "No gym found" screen. Calls onLinked after a successful claim. */
export function ClaimInviteForm({ initial = "", autoSubmit = false, onLinked }: { initial?: string; autoSubmit?: boolean; onLinked: (gymId: string) => void }) {
  const claim = useClaimInvite()
  const { refresh } = useAuth()
  const [code, setCode] = useState(initial)
  const [err, setErr] = useState<string>()
  const tried = useRef(false)

  const go = async (c: string) => {
    setErr(undefined)
    try {
      const r = await claim.mutateAsync(c)
      gymSelection.set(r.gym.id)
      await refresh()
      onLinked(r.gym.id)
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't check the code. Try again.")
    }
  }
  useEffect(() => {
    if (autoSubmit && initial && !tried.current) { tried.current = true; void go(initial) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent) => { e.preventDefault(); if (code.replace(/[^a-z0-9]/gi, "").length === 8) void go(code) }
  return (
    <form onSubmit={submit} className="mt-6 grid w-full gap-3 text-left">
      <label htmlFor="invite" className="text-sm font-medium">Invite code from your gym</label>
      <Input id="invite" autoFocus={!autoSubmit} value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(undefined) }} placeholder="ABCD-2345" maxLength={12} autoCapitalize="characters" autoComplete="off" className="h-12 text-center font-mono text-2xl tracking-widest" />
      {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
      <Button type="submit" className="h-12 text-base font-semibold" disabled={claim.isPending || code.replace(/[^a-z0-9]/gi, "").length !== 8}>
        {claim.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />} Link my membership
      </Button>
    </form>
  )
}

/** /join?code=XXXX-XXXX — the link the owner sends on WhatsApp. */
export default function Join() {
  const [params] = useSearchParams()
  const code = params.get("code") ?? ""
  const { status, me, signOut } = useAuth()
  const nav = useNavigate()

  if (!firebaseConfigured) return <SetupNeeded />
  if (status === "loading") return <Spinner />
  if (status === "signedOut") return <Navigate to={`/login?role=member&invite=${encodeURIComponent(code)}`} replace />

  return (
    <FullScreen>
      <Logo className="mb-8" />
      <PartyPopper className="size-10 text-primary" />
      <h1 className="headline mt-4 text-3xl">Link your membership</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Signed in as <b className="text-foreground">{me?.user?.email ?? me?.user?.phone ?? "you"}</b>. {code ? "Checking your invite…" : "Enter the code your gym sent you."}
      </p>
      <ClaimInviteForm initial={code} autoSubmit={!!code} onLinked={() => nav("/member", { replace: true })} />
      <div className="mt-6 flex gap-4 text-sm">
        {me?.gyms.some((g) => g.role === "member") && <Link to="/member" className="text-primary hover:underline">Go to my membership</Link>}
        <button className="text-muted-foreground hover:text-foreground" onClick={() => signOut()}>Use a different Google account</button>
      </div>
    </FullScreen>
  )
}
