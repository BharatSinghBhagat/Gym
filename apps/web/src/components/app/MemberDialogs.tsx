import { InviteShare } from "@/components/app/Invite"
import { PaymentLine } from "@/components/app/PaymentBits"
import { CalendarPlus, History, Loader2, MessageCircle, Pencil, Phone, Receipt, UserX } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { RenewalFields } from "@/components/app/RenewalFields"
import { StatusBadge } from "@/components/app/StatusBadge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"
import { daysBetween, fmtDate, fmtDateTime, shiftDays } from "@/lib/dates"
import { initials, inr } from "@/lib/format"
import { useCreateMember, useGym, useMember, usePayments, usePlans, useRenew, useSetMemberStatus, useUpdateMember, type MembershipInput } from "@/lib/queries"
import type { MemberDetail, MembershipPeriod } from "@/lib/types"
import { KeyRound } from "lucide-react"

const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)
export const displayPhone = (e164: string) => `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`

/** Latest period (by end date) → PRD §8 renewal suggestion: day after it ends, or today if already expired. */
function latestPeriod(ms: MembershipPeriod[]) {
  return [...ms].sort((a, b) => b.endDate.localeCompare(a.endDate))[0]
}
export function suggestedStart(ms: MembershipPeriod[], today: string) {
  const last = latestPeriod(ms)
  return last && last.endDate >= today ? shiftDays(last.endDate, 1) : today
}

/* ───────── Add member ───────── */
export function AddMemberDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: plans = [] } = usePlans()
  const { data: gym } = useGym()
  const today = gym?.today ?? new Date().toISOString().slice(0, 10)
  const create = useCreateMember()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [assign, setAssign] = useState(true)
  const [renewal, setRenewal] = useState<MembershipInput>({ planId: "", startDate: today })
  const [optIn, setOptIn] = useState(true)
  const [err, setErr] = useState<string>()
  const [created, setCreated] = useState<MemberDetail>()

  useEffect(() => {
    if (!open) return
    setName(""); setPhone(""); setEmail(""); setErr(undefined); setAssign(true); setCreated(undefined)
    setRenewal({ planId: plans.find((p) => p.active)?.id ?? "", startDate: today })
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // The dialog can open (e.g. via ?add=1) before plans/gym have loaded — fill defaults once they arrive.
  useEffect(() => {
    if (!open) return
    setRenewal((r) => ({
      planId: r.planId || plans.find((p) => p.active)?.id || "",
      startDate: gym && r.startDate !== gym.today && !r.planId ? gym.today : r.startDate,
    }))
  }, [open, plans, gym])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return setErr("Please enter the member's full name.")
    if (!/^[6-9]\d{9}$/.test(phone)) return setErr("Enter a valid 10-digit WhatsApp number.")
    if (assign && !renewal.planId) return setErr("Choose a plan, or turn off “Assign a plan now”.")
    try {
      const m = await create.mutateAsync({ name: name.trim(), phone, email: email || null, whatsappOptIn: optIn, membership: assign ? renewal : undefined })
      toast.success(`${name.trim()} added`)
      if (m.invite) setCreated(m) // next step: share the app invite
      else onOpenChange(false) // already has a login (e.g. member of another gym) — linked straight away
    } catch (e2) {
      setErr(errMsg(e2, "Couldn't add the member"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">{created ? "Member added ✓" : "Add member"}</DialogTitle>
          <DialogDescription>{created ? "Send them the app invite now — it takes one tap." : "After saving, you'll get an invite to send them on WhatsApp."}</DialogDescription>
        </DialogHeader>
        {created?.invite ? (
          <>
            <InviteShare name={created.name} phone={created.phone} invite={created.invite} />
            <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
          </>
        ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="am-name">Full name</Label>
              <Input id="am-name" value={name} onChange={(e) => setName(e.target.value)} className="h-10" autoFocus />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="am-phone">WhatsApp number</Label>
              <Input id="am-phone" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setErr(undefined) }} className="h-10" placeholder="10 digits" />
              <p className="text-xs text-muted-foreground">Their app invite is sent here, so check it's right.</p>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="am-email">Email <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="am-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border p-3 luxe:rounded-sm">
            <Label htmlFor="am-assign" className="font-medium">Assign a plan now</Label>
            <Switch id="am-assign" checked={assign} onCheckedChange={setAssign} />
          </div>
          {assign && <RenewalFields plans={plans} value={renewal} onChange={setRenewal} />}
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={optIn} onCheckedChange={(c) => setOptIn(!!c)} className="mt-0.5" />
            <span>Member consented to WhatsApp reminders <span className="block text-xs text-muted-foreground">Consent time & source are stored. No messages are sent without opt-in.</span></span>
          </label>
          {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" className="font-semibold" disabled={create.isPending}>{create.isPending && <Loader2 className="animate-spin" />} Add member</Button>
          </DialogFooter>
        </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ───────── Renew (explicit confirmation step) ───────── */
export function RenewDialog({ memberId, onOpenChange }: { memberId?: string; onOpenChange: (o: boolean) => void }) {
  const { data: m } = useMember(memberId)
  const { data: plans = [] } = usePlans()
  const renew = useRenew()
  const [val, setVal] = useState<MembershipInput>({ planId: "", startDate: "" })
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string>()

  useEffect(() => {
    if (!m) return
    const last = latestPeriod(m.memberships)
    const plan = plans.find((p) => p.id === last?.planId && p.active) ?? plans.find((p) => p.active)
    setVal({ planId: plan?.id ?? "", startDate: suggestedStart(m.memberships, m.today) })
    setConfirm(false)
    setErr(undefined)
  }, [m?.id, plans.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const last = m && latestPeriod(m.memberships)
  const expired = !last || last.endDate < (m?.today ?? "")

  return (
    <Dialog open={!!memberId} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">Renew membership</DialogTitle>
          <DialogDescription>
            {m ? <>{m.name} · {last ? `latest: ${last.planName}, ends ${fmtDate(last.endDate)}` : "no membership yet"}</> : "Loading…"}
          </DialogDescription>
        </DialogHeader>
        {!m ? <Skeleton className="h-48" /> : (
          <>
            <RenewalFields
              plans={plans}
              value={val}
              onChange={(v) => { setVal(v); setConfirm(false); setErr(undefined) }}
              hint={expired ? "Membership already expired — suggested start is today. You can pick a future date." : "Renewing early — suggested start is the day after the current membership ends."}
            />
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm luxe:rounded-sm">
              <Checkbox checked={confirm} onCheckedChange={(c) => setConfirm(!!c)} className="mt-0.5" />
              I've checked these dates. Create the new membership period.
            </label>
            {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!m || !confirm || !val.planId || renew.isPending}
            className="font-semibold"
            onClick={async () => {
              try {
                await renew.mutateAsync({ memberId: m!.id, ...val })
                toast.success("Membership saved", { description: `${m!.name} · from ${fmtDate(val.startDate)}` })
                onOpenChange(false)
              } catch (e) {
                setErr(errMsg(e, "Couldn't save the membership"))
              }
            }}
          >
            {renew.isPending && <Loader2 className="animate-spin" />} Confirm renewal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ───────── Edit ───────── */
export function EditMemberDialog({ memberId, onOpenChange }: { memberId?: string; onOpenChange: (o: boolean) => void }) {
  const { data: m } = useMember(memberId)
  const update = useUpdateMember()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [notes, setNotes] = useState("")
  const [optIn, setOptIn] = useState(false)
  const [phone, setPhone] = useState("")
  useEffect(() => { if (m) { setName(m.name); setEmail(m.email ?? ""); setNotes(m.notes ?? ""); setOptIn(m.whatsappOptIn); setPhone(m.phone.replace(/^\+91/, "")) } }, [m?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const phoneOk = /^[6-9]\d{9}$/.test(phone)
  const phoneChanged = !!m && `+91${phone}` !== m.phone
  return (
    <Dialog open={!!memberId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">Edit member</DialogTitle>
          <DialogDescription>Only you (the owner) can change these details. Members can't change their WhatsApp number.</DialogDescription>
        </DialogHeader>
        {!m ? <Skeleton className="h-64" /> : (
          <div className="grid gap-4">
            <div className="grid gap-2"><Label htmlFor="em-n">Full name</Label><Input id="em-n" className="h-10" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="grid gap-2">
              <Label htmlFor="em-p">WhatsApp number</Label>
              <div className="flex h-10 items-center rounded-lg border border-input bg-input/20 focus-within:ring-3 focus-within:ring-ring/50 luxe:rounded-sm">
                <span className="border-r border-border px-3 text-sm text-muted-foreground">+91</span>
                <input id="em-p" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} className="h-full flex-1 bg-transparent px-3 text-sm outline-none" aria-invalid={!phoneOk} />
              </div>
              <p className={cn("text-xs", phoneOk ? "text-muted-foreground" : "text-destructive")}>{phoneOk ? "Used for app invites and WhatsApp reminders. Changing it doesn't affect their Google login." : "Enter a valid 10-digit number"}</p>
            </div>
            <div className="grid gap-2"><Label htmlFor="em-e">Email</Label><Input id="em-e" type="email" className="h-10" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="grid gap-2"><Label htmlFor="em-no">Notes</Label><Textarea id="em-no" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Injuries, preferences…" /></div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3 luxe:rounded-sm">
              <Label htmlFor="em-wa">WhatsApp reminders opt-in</Label>
              <Switch id="em-wa" checked={optIn} onCheckedChange={setOptIn} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            className="font-semibold"
            disabled={!m || name.trim().length < 2 || !phoneOk || update.isPending}
            onClick={async () => {
              try {
                await update.mutateAsync({ id: m!.id, name: name.trim(), email: email || null, notes: notes || null, whatsappOptIn: optIn, ...(phoneChanged ? { phone } : {}) })
                toast.success("Member updated")
                onOpenChange(false)
              } catch (e) {
                toast.error(errMsg(e, "Couldn't save"))
              }
            }}
          >
            {update.isPending && <Loader2 className="animate-spin" />} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ───────── Deactivate / reactivate ───────── */
export function DeactivateDialog({ member, onOpenChange }: { member?: { id: string; name: string; status: string }; onOpenChange: (o: boolean) => void }) {
  const set = useSetMemberStatus()
  const deact = member?.status !== "Deactivated"
  return (
    <Dialog open={!!member} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{deact ? `Deactivate ${member?.name}?` : `Reactivate ${member?.name}?`}</DialogTitle>
          <DialogDescription>
            {deact ? "They lose access to the member portal. All membership and audit history is kept." : "They regain access to the member portal."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant={deact ? "destructive" : "default"}
            disabled={set.isPending}
            onClick={async () => {
              try {
                await set.mutateAsync({ id: member!.id, status: deact ? "Deactivated" : "Active" })
                toast.success(deact ? "Member deactivated" : "Member reactivated")
                onOpenChange(false)
              } catch (e) {
                toast.error(errMsg(e, "Couldn't update status"))
              }
            }}
          >
            {set.isPending && <Loader2 className="animate-spin" />} {deact ? "Deactivate" : "Reactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ───────── Detail sheet ───────── */
export function MemberSheet({ memberId, tab = "overview", onOpenChange, onAction }: {
  memberId?: string
  tab?: string
  onOpenChange: (o: boolean) => void
  onAction: (a: "renew" | "edit" | "deactivate" | "invite" | "resetLogin", m: MemberDetail) => void
}) {
  const { data: m, isLoading } = useMember(memberId)
  const [t, setT] = useState(tab)
  useEffect(() => setT(tab), [tab, memberId])

  const today = m?.today ?? ""
  const current = m && (m.memberships.find((x) => x.status === "Active") ?? [...m.memberships].reverse().find((x) => x.status === "Upcoming") ?? m.memberships[0])
  const next = current?.status === "Active" ? [...(m?.memberships ?? [])].reverse().find((x) => x.status === "Upcoming") : undefined
  const daysLeft = current ? daysBetween(today, current.endDate) : undefined

  return (
    <Sheet open={!!memberId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {isLoading || !m ? (
          <div className="space-y-4 p-6"><Skeleton className="h-14 w-14 rounded-full" /><Skeleton className="h-6 w-48" /><Skeleton className="h-40" /></div>
        ) : (
          <>
            <SheetHeader className="border-b border-border pb-5">
              <div className="flex items-center gap-4">
                <Avatar className="size-14 ring-2 ring-primary/40"><AvatarFallback className="bg-primary/15 text-lg font-semibold text-primary">{initials(m.name)}</AvatarFallback></Avatar>
                <div className="min-w-0">
                  <SheetTitle className="headline text-2xl">{m.name}</SheetTitle>
                  <SheetDescription className="flex flex-wrap items-center gap-2">
                    <a href={`tel:${m.phone}`} className="inline-flex items-center gap-1 hover:text-foreground"><Phone className="size-3.5" />{displayPhone(m.phone)}</a>
                    <StatusBadge status={m.status} />
                  </SheetDescription>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <Button size="sm" className="h-9" onClick={() => onAction("renew", m)}><CalendarPlus /> Renew</Button>
                <Button size="sm" variant="outline" className="h-9" onClick={() => onAction("edit", m)}><Pencil /> Edit</Button>
                {!m.linked && m.status !== "Deactivated" && <Button size="sm" variant="outline" className="h-9" onClick={() => onAction("invite", m)}><KeyRound /> {m.inviteExpiresAt ? "Resend invite" : "Send app invite"}</Button>}
                {m.linked && m.status !== "Deactivated" && <Button size="sm" variant="outline" className="h-9" onClick={() => onAction("resetLogin", m)}><KeyRound /> Reset app login</Button>}
                <Button size="sm" variant="outline" className="h-9" onClick={() => onAction("deactivate", m)}><UserX /> {m.status === "Deactivated" ? "Reactivate" : "Deactivate"}</Button>
              </div>
            </SheetHeader>

            <Tabs value={t} onValueChange={setT} className="px-4 pb-6">
              <TabsList className="w-full">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="history"><History className="size-3.5" /> Memberships</TabsTrigger>
                <TabsTrigger value="payments"><Receipt className="size-3.5" /> Payments</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="mt-4 grid gap-3">
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ["Membership", <StatusBadge key="s" status={current?.status ?? "None"} />],
                    ["Portal access", m.linked ? "Signed in ✓" : "Not signed in yet"],
                    ["Current plan", current?.planName ?? "—"],
                    ["Expiry", current ? fmtDate(current.endDate) : "—"],
                    ["Joined", fmtDate(m.joinedAt)],
                    ["Days left", daysLeft !== undefined && daysLeft >= 0 ? daysLeft : "—"],
                  ] as const).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-border p-3 luxe:rounded-sm">
                      <p className="text-xs text-muted-foreground">{k}</p>
                      <div className="mt-1 font-medium">{v}</div>
                    </div>
                  ))}
                </div>
                {next && <p className="rounded-lg bg-info/10 px-3 py-2 text-sm text-info">Renewed: next period {fmtDate(next.startDate)} → {fmtDate(next.endDate)}</p>}
                <div className="rounded-lg border border-border p-3 text-sm luxe:rounded-sm">
                  <p className="flex items-center gap-2 font-medium"><MessageCircle className="size-4 text-primary" /> WhatsApp</p>
                  <p className="mt-1 text-muted-foreground">{m.whatsappOptIn ? `Opted in · ${fmtDateTime(m.consentAt ?? undefined)}` : "Not opted in — no reminders will be sent."}</p>
                </div>
                {m.email && <p className="text-sm text-muted-foreground">Email: <span className="text-foreground">{m.email}</span></p>}
                {m.notes && <p className="text-sm text-muted-foreground">Notes: <span className="text-foreground">{m.notes}</span></p>}
              </TabsContent>

              <TabsContent value="history" className="mt-4">
                <ol className="relative ml-2 border-l border-border">
                  {m.memberships.map((h) => (
                    <li key={h.id} className="mb-5 ml-5">
                      <span className="absolute -left-1.5 mt-1.5 size-3 rounded-full border-2 border-background bg-primary" />
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">{h.planName}{h.durationUnit === "days" && <span className="text-xs text-muted-foreground"> · {h.durationValue} days</span>}</p>
                        <StatusBadge status={h.status} />
                      </div>
                      <p className="text-sm text-muted-foreground">{fmtDate(h.startDate)} → {fmtDate(h.endDate)}</p>
                      <p className="text-xs text-muted-foreground">Agreed fee {inr(h.fee)}</p>
                    </li>
                  ))}
                  {m.memberships.length === 0 && <p className="ml-5 text-sm text-muted-foreground">No memberships yet.</p>}
                </ol>
              </TabsContent>

              <TabsContent value="payments" className="mt-4">
                <MemberPayments memberId={m.id} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function MemberPayments({ memberId }: { memberId: string }) {
  const { data, isLoading } = usePayments({ memberId, sort: "-date", limit: 25 })
  if (isLoading) return <Skeleton className="h-32" />
  if (!data?.items.length) return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No payments yet. Use <b>Payments → Add payment</b> to record cash.</p>
  return (
    <div className="grid gap-2">
      {data.items.map((p) => <Link key={p.id} to={`/owner/payments?review=${p.id}`} className="block"><PaymentLine p={p} /></Link>)}
    </div>
  )
}
