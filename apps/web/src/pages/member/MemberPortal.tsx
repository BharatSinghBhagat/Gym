import { FirebaseError } from "firebase/app"
import { GoogleAuthProvider, linkWithPopup } from "firebase/auth"
import { AlertTriangle, ArrowLeft, CalendarDays, Clock3, Loader2, LogOut, Receipt, Upload } from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { displayPhone } from "@/components/app/MemberDialogs"
import { StatusBadge } from "@/components/app/StatusBadge"
import { Logo } from "@/components/shared/Logo"
import { WhatsAppIcon } from "@/components/shared/SocialIcons"
import { ThemeToggle } from "@/components/shared/ThemeToggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiError } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { daysBetween, fmtDate } from "@/lib/dates"
import { firebaseAuth } from "@/lib/firebase"
import { initials, inr } from "@/lib/format"
import { useMyMembership, useMyPayments, useUpdateProfile } from "@/lib/queries"
import { PaymentLine, ProofToggle } from "@/components/app/PaymentBits"
import { SubmitPaymentDialog } from "@/components/app/SubmitPayment"

function Ring({ pct, children }: { pct: number; children: React.ReactNode }) {
  const r = 52, c = 2 * Math.PI * r
  return (
    <div className="relative size-32 shrink-0 sm:size-36">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-white/10" />
        <motion.circle cx="60" cy="60" r={r} fill="none" stroke="var(--primary)" strokeWidth="8" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

const toWa = (e164?: string | null) => e164?.replace(/\D/g, "")

export default function MemberPortal() {
  const { data, isLoading, error, refetch } = useMyMembership()
  const { me, signOut, firebaseUser, gymFor } = useAuth()
  const nav = useNavigate()
  const [paying, setPaying] = useState(false)
  const { data: myPayments } = useMyPayments()

  if (isLoading) return <PortalShell><Skeleton className="mt-6 h-12 w-64" /><Skeleton className="mt-6 h-56 rounded-3xl" /><Skeleton className="mt-4 h-14" /></PortalShell>
  if (error || !data)
    return (
      <PortalShell>
        <div className="mt-16 flex flex-col items-center text-center">
          <AlertTriangle className="size-10 text-destructive" />
          <p className="mt-3 font-medium">Couldn't load your membership</p>
          <p className="text-sm text-muted-foreground">{error instanceof ApiError ? error.message : "Unexpected error"}</p>
          <Button className="mt-4" variant="outline" onClick={() => refetch()}>Retry</Button>
        </div>
      </PortalShell>
    )

  const { member: m, current: cur, next, memberships, gym } = data
  const today = m.today // gym-local date from the API
  const total = cur ? daysBetween(cur.startDate, cur.endDate) + 1 : 1
  const left = cur ? Math.max(0, daysBetween(today, cur.endDate)) : 0
  const pct = cur ? (cur.status === "Upcoming" ? 1 : Math.min(1, left / total)) : 0
  const ownerGym = gymFor("owner")

  return (
    <PortalShell
      right={
        <DropdownMenu>
          <DropdownMenuTrigger className="rounded-full" aria-label="Account"><Avatar className="size-9 ring-2 ring-primary/40"><AvatarFallback className="bg-primary/15 text-sm font-semibold text-primary">{initials(m.name)}</AvatarFallback></Avatar></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{m.name}<p className="text-xs font-normal text-muted-foreground">{gym.name}</p></DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link to="/"><ArrowLeft /> Back to website</Link></DropdownMenuItem>
            {ownerGym && <DropdownMenuItem asChild><Link to="/owner">Owner workspace</Link></DropdownMenuItem>}
            <DropdownMenuItem onClick={async () => { await signOut(); nav("/login") }}><LogOut /> Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      <p className="eyebrow">{gym.name}</p>
      <h1 className="headline mt-2 text-4xl sm:text-5xl">Hey {m.name.split(" ")[0]} 👋</h1>

      <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative mt-6 overflow-hidden rounded-3xl border border-primary/30 text-white luxe:rounded-md">
        <img src="/images/g-2.jpg" alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-black/95 via-black/85 to-black/60" />
        <div className="relative flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="flex-1">
            <StatusBadge status={cur?.status ?? "None"} />
            <p className="headline mt-4 text-4xl sm:text-5xl">{cur?.planName ?? "No plan yet"}</p>
            {cur ? (
              <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-white/50">Started</p><p className="font-medium">{fmtDate(cur.startDate)}</p></div>
                <div><p className="text-white/50">Valid till</p><p className="font-medium">{fmtDate(cur.endDate)}</p></div>
              </div>
            ) : <p className="mt-3 text-sm text-white/70">Your gym hasn't assigned a plan yet.</p>}
            {next && <p className="mt-4 rounded-lg bg-white/10 px-3 py-2 text-xs">✓ Renewed — next period {fmtDate(next.startDate)} → {fmtDate(next.endDate)}</p>}
            <p className="mt-5 font-mono text-xs tracking-widest text-white/40">{gym.name.toUpperCase()}<span className="block whitespace-nowrap">{displayPhone(m.phone)}</span></p>
          </div>
          <Ring pct={pct}>
            <span className="headline text-4xl">{cur?.status === "Expired" ? 0 : cur?.status === "Upcoming" ? daysBetween(today, cur.startDate) : left}</span>
            <span className="text-[0.65rem] tracking-widest text-white/60 uppercase">{cur?.status === "Upcoming" ? "days to start" : "days left"}</span>
          </Ring>
        </div>
      </motion.section>

      {cur?.status === "Expired" && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm luxe:rounded-sm">
          <Clock3 className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div><p className="font-medium text-destructive">Membership expired</p><p className="text-muted-foreground">Pay by UPI and tap <b>Submit payment</b>, or pay at the front desk.</p></div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button className="h-14 text-base font-semibold" onClick={() => setPaying(true)}><Upload /> Submit payment</Button>
        <Button asChild variant="outline" className="h-14 text-base" disabled={!gym.contactPhone}>
          <a href={`https://wa.me/${toWa(gym.contactPhone)}?text=${encodeURIComponent(`Hi, this is ${m.name}. I have a question about my membership.`)}`} target="_blank" rel="noreferrer"><WhatsAppIcon className="text-[#25D366]" /> Front desk</a>
        </Button>
      </div>
      {(() => {
        const pending = myPayments?.filter((p) => p.status === "Pending").length ?? 0
        const rejected = myPayments?.[0]?.status === "Rejected" ? myPayments[0] : undefined
        return pending ? <p className="mt-2 text-center text-xs text-warning">{pending} payment{pending > 1 ? "s" : ""} waiting for the gym to check</p>
          : rejected ? <p className="mt-2 text-center text-xs text-destructive">Your last payment was not accepted: {rejected.rejectionReason}</p>
          : <p className="mt-2 text-center text-xs text-muted-foreground">Paid by UPI? Send the screenshot here and the gym will renew your plan.</p>
      })()}
      <SubmitPaymentDialog open={paying} onOpenChange={setPaying} today={today} defaultPlanId={(next ?? cur)?.planId} />

      <Tabs defaultValue="history" className="mt-8">
        <TabsList className="w-full">
          <TabsTrigger value="history"><CalendarDays className="size-4" /> History</TabsTrigger>
          <TabsTrigger value="payments"><Receipt className="size-4" /> Payments</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
        </TabsList>
        <TabsContent value="history" className="mt-4 flex min-w-0 flex-col gap-2">
          {memberships.map((h) => (
            <div key={h.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 luxe:rounded-sm">
              <div className="min-w-0"><p className="font-semibold">{h.planName}</p><p className="truncate text-xs text-muted-foreground">{fmtDate(h.startDate)} → {fmtDate(h.endDate)} · {inr(h.fee)}</p></div>
              <StatusBadge status={h.status} />
            </div>
          ))}
          {memberships.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No memberships yet.</p>}
        </TabsContent>
        <TabsContent value="payments" className="mt-4">
          {!myPayments ? <Skeleton className="h-24" /> : myPayments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No payments yet.</p>
          ) : (
            <div className="grid gap-2">
              {myPayments.map((p) => (
                <PaymentLine key={p.id} p={p} extra={p.hasProof ? <ProofToggle path={`/me/payments/${p.id}/proof`} /> : undefined} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="profile" className="mt-4">
          <Profile name={m.name} email={m.email} optIn={m.whatsappOptIn} phone={m.phone} googleLinked={!!firebaseUser?.providerData.some((p) => p.providerId === "google.com")} meEmail={me?.user?.email ?? null} />
        </TabsContent>
      </Tabs>
    </PortalShell>
  )
}

function PortalShell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="min-h-svh pb-24">
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <Link to="/" aria-label="Website"><Logo /></Link>
          <div className="ml-auto flex items-center gap-2"><ThemeToggle />{right}</div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-6">{children}</main>
    </div>
  )
}

function Profile({ name, email, optIn, phone, googleLinked, meEmail }: { name: string; email: string | null; optIn: boolean; phone: string; googleLinked: boolean; meEmail: string | null }) {
  const update = useUpdateProfile()
  const [n, setN] = useState(name)
  const [e, setE] = useState(email ?? "")
  const [linking, setLinking] = useState(false)
  const [linked, setLinked] = useState(googleLinked)
  useEffect(() => { setN(name); setE(email ?? "") }, [name, email])

  const save = async (patch: { name?: string; email?: string | null; whatsappOptIn?: boolean }, msg: string) => {
    try { await update.mutateAsync(patch); toast.success(msg) } catch (err) { toast.error(err instanceof ApiError ? err.message : "Couldn't save") }
  }
  const linkGoogle = async () => {
    setLinking(true)
    try {
      await linkWithPopup(firebaseAuth().currentUser!, new GoogleAuthProvider())
      setLinked(true)
      toast.success("Google linked — you can now sign in with Google too")
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : ""
      toast.error(code === "auth/credential-already-in-use" ? "That Google account is already used by another login." : code === "auth/provider-already-linked" ? "Google is already linked." : "Couldn't link Google")
    } finally {
      setLinking(false)
    }
  }

  return (
    <div className="grid gap-4 rounded-2xl border border-border bg-card p-5 luxe:rounded-sm">
      <div className="grid gap-2"><Label htmlFor="mp-n">Name</Label><Input id="mp-n" className="h-11" value={n} onChange={(ev) => setN(ev.target.value)} /></div>
      <div className="grid gap-2"><Label>Mobile (verified)</Label><Input className="h-11" value={displayPhone(phone)} disabled /></div>
      <div className="grid gap-2"><Label htmlFor="mp-e">Email</Label><Input id="mp-e" type="email" className="h-11" value={e} onChange={(ev) => setE(ev.target.value)} placeholder="Add an email" /></div>
      <Button className="w-fit" disabled={update.isPending || n.trim().length < 2} onClick={() => save({ name: n.trim(), email: e.trim() || null }, "Profile saved")}>
        {update.isPending && <Loader2 className="animate-spin" />} Save
      </Button>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 luxe:rounded-sm">
        <div><p className="text-sm font-medium">WhatsApp reminders</p><p className="text-xs text-muted-foreground">Expiry reminders and payment updates</p></div>
        <Switch checked={optIn} disabled={update.isPending} onCheckedChange={(c) => save({ whatsappOptIn: c }, c ? "WhatsApp reminders on" : "WhatsApp reminders off")} aria-label="WhatsApp reminders" />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 luxe:rounded-sm">
        <div><p className="text-sm font-medium">Google sign-in</p><p className="text-xs text-muted-foreground">{linked ? `Linked${meEmail ? ` · ${meEmail}` : ""}` : "Link Google to sign in without OTP"}</p></div>
        {linked ? <span className="text-xs font-medium text-success">Linked ✓</span> : <Button size="sm" variant="outline" disabled={linking} onClick={linkGoogle}>{linking && <Loader2 className="animate-spin" />} Link Google</Button>}
      </div>
    </div>
  )
}
