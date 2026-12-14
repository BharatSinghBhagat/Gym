import type { ColumnDef } from "@tanstack/react-table"
import { AlertTriangle, Check, FileImage, IndianRupee, Loader2, Plus, RotateCcw, Search, ShieldAlert, SlidersHorizontal, X } from "lucide-react"
import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { PageHeader } from "@/components/app/common"
import { DataGrid, useUrlState, type SortState } from "@/components/app/DataGrid"
import { displayPhone } from "@/components/app/MemberDialogs"
import { methodLabel, ProofImage } from "@/components/app/PaymentBits"
import { RenewalFields } from "@/components/app/RenewalFields"
import { StatusBadge } from "@/components/app/StatusBadge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ApiError } from "@/lib/api"
import { fmtDate, fmtDateTime } from "@/lib/dates"
import { initials, inr } from "@/lib/format"
import { useApprovePayment, useGym, useMembers, usePayment, usePayments, usePlans, useRecordPayment, useRejectPayment, type MembershipInput } from "@/lib/queries"
import type { MemberListItem, PayMethod, PaymentItem, Plan } from "@/lib/types"
import { cn } from "@/lib/utils"

const METHODS: PayMethod[] = ["Cash", "UPI", "Card", "Other"]
const RANGES = [["today", "Today"], ["7d", "Last 7 days"], ["month", "This month"], ["90d", "Last 90 days"]] as const
const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)
const REJECT_REASONS = ["Payment not found in UPI statement", "Amount does not match the plan fee", "Screenshot unclear — please send again"]

export default function Payments() {
  const [params, setParams] = useSearchParams()
  const { get, set } = useUrlState(params, setParams)
  const [record, setRecord] = useState(false)

  const q = get("q"), status = get("status", "all"), method = get("method", "all"), range = get("range", "all")
  const sortRaw = get("sort", "status")
  const sort: SortState = { key: sortRaw.replace("-", ""), dir: sortRaw.startsWith("-") ? "desc" : "asc" }
  const page = Number(get("page", "1")) || 1
  const size = Number(get("size", "10")) || 10
  const review = get("review") || undefined
  const mode = get("mode", "review") as "review" | "approve" | "reject"

  // Debounce typing → URL (→ API)
  const [searchInput, setSearchInput] = useState(q)
  useEffect(() => setSearchInput(q), [q])
  useEffect(() => {
    if (searchInput === q) return
    const t = setTimeout(() => set({ q: searchInput }), 300)
    return () => clearTimeout(t)
  }, [searchInput]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isLoading, error, refetch } = usePayments({
    search: q || undefined,
    status: status !== "all" ? status : undefined,
    method: method !== "all" ? method : undefined,
    range: range !== "all" ? range : undefined,
    sort: sortRaw,
    page,
    limit: size,
  })
  const items = data?.items ?? []
  const counts = data?.counts
  const activeFilters = [status, method, range].filter((v) => v !== "all").length
  const reset = () => { setSearchInput(""); setParams(new URLSearchParams(), { replace: true }) }
  const open = (id: string, m: "review" | "approve" | "reject" = "review") => set({ review: id, mode: m }, false)

  const columns: ColumnDef<PaymentItem>[] = [
    {
      id: "member", header: "Member",
      cell: ({ row: { original: p } }) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-9"><AvatarFallback className="bg-primary/12 text-xs font-semibold text-primary">{initials(p.memberName)}</AvatarFallback></Avatar>
          <div className="min-w-0"><p className="truncate font-medium">{p.memberName}</p><p className="font-mono text-xs text-muted-foreground">{p.memberPhone && displayPhone(p.memberPhone)}</p></div>
        </div>
      ),
    },
    { id: "amount", header: "Amount", meta: { sortKey: "amount" }, cell: ({ row: { original: p } }) => <span className="font-semibold tabular-nums">{inr(p.amount)}</span> },
    { id: "method", header: "Method", cell: ({ row: { original: p } }) => <span className="text-sm">{methodLabel(p.method)}<span className="block text-xs text-muted-foreground">{p.source === "owner" ? "Recorded by you" : "Sent by member"}</span></span> },
    { id: "ref", header: "Reference", cell: ({ row: { original: p } }) => p.reference ? <span className="font-mono text-xs">{p.reference}</span> : <span className="text-muted-foreground">—</span> },
    { id: "date", header: "Paid / sent", meta: { sortKey: "date" }, cell: ({ row: { original: p } }) => <div className="text-sm"><p>{fmtDate(p.paidAt)}</p><p className="text-xs text-muted-foreground">{fmtDateTime(p.submittedAt)}</p></div> },
    { id: "status", header: "Status", cell: ({ row: { original: p } }) => <StatusBadge status={p.status} /> },
    {
      id: "actions", header: () => <span className="sr-only">Actions</span>, meta: { className: "text-right" },
      cell: ({ row: { original: p } }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {p.hasProof && <Button variant="ghost" size="icon-sm" aria-label="View screenshot" onClick={() => open(p.id)}><FileImage /></Button>}
          {p.status === "Pending" ? (
            <>
              <Button size="sm" variant="outline" className="h-8 text-destructive hover:text-destructive" onClick={() => open(p.id, "reject")}>Reject</Button>
              <Button size="sm" className="h-8 font-semibold" onClick={() => open(p.id, "approve")}>Approve</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" className="h-8" onClick={() => open(p.id)}>Details</Button>
          )}
        </div>
      ),
    },
  ]

  const filterControls = (stack = false) => (
    <>
      {([
        ["status", "Status", [["Pending", "Pending"], ["Approved", "Approved"], ["Rejected", "Rejected"]]],
        ["method", "Method", METHODS.map((m) => [m, m])],
        ["range", "Date", RANGES],
      ] as const).map(([k, label, opts]) => (
        <div key={k} className={cn(stack && "grid gap-2")}>
          {stack && <Label>{label}</Label>}
          <Select value={get(k, "all")} onValueChange={(v) => set({ [k]: v })}>
            <SelectTrigger aria-label={label} className={cn("h-9", stack ? "h-11 w-full" : "min-w-34", get(k, "all") !== "all" && "border-primary/60 text-primary")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{stack ? "Any" : `${label}: All`}</SelectItem>
              {opts.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ))}
    </>
  )

  return (
    <>
      <PageHeader
        title="Payments"
        sub={<>{counts ? `${counts.Pending} waiting for review · ` : ""}Only <b className="text-foreground">approved</b> payments count towards revenue.</>}
        actions={<Button className="h-10 font-semibold" onClick={() => setRecord(true)}><Plus /> Add payment</Button>}
      />

      {/* status quick tabs */}
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
        {(["all", "Pending", "Approved", "Rejected"] as const).map((s) => {
          const n = counts ? (s === "all" ? counts.all : counts[s]) : undefined
          return (
            <button key={s} onClick={() => set({ status: s })} className={cn("flex h-9 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors luxe:rounded-sm", status === s ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
              {s === "all" ? "All" : s}{n !== undefined && <span className={cn("rounded-full px-1.5 text-xs", status === s ? "bg-primary-foreground/20" : "bg-muted")}>{n}</span>}
            </button>
          )
        })}
      </div>

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search member, mobile or UPI ref…" className="h-10 pl-9" aria-label="Search payments" />
            {searchInput && <button onClick={() => { setSearchInput(""); set({ q: "" }) }} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted-foreground" aria-label="Clear search"><X className="size-4" /></button>}
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="h-10 lg:hidden"><SlidersHorizontal /> Filters{activeFilters > 0 && <span className="rounded-full bg-primary px-1.5 text-[0.7rem] font-bold text-primary-foreground">{activeFilters}</span>}</Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-2xl">
              <SheetHeader><SheetTitle>Filter payments</SheetTitle></SheetHeader>
              <div className="grid gap-4 px-4">
                {filterControls(true)}
                <div className="grid gap-2">
                  <Label>Sort by</Label>
                  <Select value={sortRaw} onValueChange={(v) => set({ sort: v })}>
                    <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="status">Pending first</SelectItem>
                      <SelectItem value="-date">Newest payment date</SelectItem>
                      <SelectItem value="date">Oldest payment date</SelectItem>
                      <SelectItem value="-amount">Highest amount</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <SheetFooter className="flex-row">
                <Button variant="outline" className="h-11 flex-1" onClick={reset}>Reset</Button>
                <SheetTrigger asChild><Button className="h-11 flex-1 font-semibold">Show {data?.total ?? ""}</Button></SheetTrigger>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          {filterControls()}
          {(activeFilters > 0 || q) && <Button variant="ghost" className="h-9 text-muted-foreground" onClick={reset}><RotateCcw /> Reset filters</Button>}
        </div>
      </div>

      {error ? (
        <div className="flex flex-col items-center rounded-2xl border border-border p-10 text-center">
          <AlertTriangle className="size-8 text-destructive" />
          <p className="mt-2 font-medium">Couldn't load payments</p>
          <p className="text-sm text-muted-foreground">{errMsg(error, "Unexpected error")}</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>Retry</Button>
        </div>
      ) : (
        <DataGrid
          columns={columns}
          data={items}
          total={data?.total ?? 0}
          page={page}
          size={size}
          sort={sort}
          onSort={(s) => set({ sort: s.dir === "desc" ? `-${s.key}` : s.key }, false)}
          onPage={(p) => set({ page: p }, false)}
          onSize={(s) => set({ size: s })}
          loading={isLoading}
          getRowId={(p) => p.id}
          onRowClick={(p) => open(p.id)}
          emptyTitle={status === "Pending" && !q ? "All caught up 🎉" : counts?.all === 0 && !q && !activeFilters ? "No payments yet" : "No payments match"}
          emptyText={status === "Pending" && !q ? "No payments are waiting for review." : counts?.all === 0 && !q && !activeFilters ? "Add a cash payment, or ask members to send their UPI screenshot from their app." : "Try changing the filters."}
          emptyAction={activeFilters || q ? <Button variant="outline" onClick={reset}><RotateCcw /> Reset filters</Button> : <Button onClick={() => setRecord(true)}><Plus /> Add payment</Button>}
          renderMobile={(p) => (
            <div className="p-4" onClick={() => open(p.id)}>
              <div className="flex items-center gap-3">
                <Avatar className="size-10"><AvatarFallback className="bg-primary/12 text-xs font-semibold text-primary">{initials(p.memberName)}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.memberName}</p>
                  <p className="truncate text-xs text-muted-foreground">{methodLabel(p.method)} · {fmtDate(p.paidAt)}{p.hasProof ? " · 📎 screenshot" : ""}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums">{inr(p.amount)}</p>
                  <StatusBadge status={p.status} className="mt-1" />
                </div>
              </div>
              {p.status === "Pending" && (
                <div className="mt-3 grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
                  <Button variant="outline" className="h-10 text-destructive" onClick={() => open(p.id, "reject")}>Reject</Button>
                  <Button className="h-10 font-semibold" onClick={() => open(p.id, "approve")}>Review & approve</Button>
                </div>
              )}
            </div>
          )}
        />
      )}

      <ReviewDialog id={review} mode={mode} setMode={(m) => set({ mode: m }, false)} onClose={() => set({ review: undefined, mode: undefined }, false)} />
      <RecordDialog open={record} onOpenChange={setRecord} />
    </>
  )
}

/** Default plan for a renewal: the plan the member picked, else one whose fee matches, else their current plan, else the first active one. */
function pickPlan(plans: Plan[], amount?: number, ...preferIds: (string | null | undefined)[]) {
  const active = plans.filter((p) => p.active)
  for (const id of preferIds) { const hit = active.find((p) => p.id === id); if (hit) return hit }
  return (amount && active.find((p) => p.fee === amount)) || active[0]
}

function RenewToggle({ on, setOn, plans, value, onChange, confirm, setConfirm, amount, label }: {
  on: boolean; setOn: (b: boolean) => void; plans: Plan[]; value: MembershipInput; onChange: (v: MembershipInput) => void
  confirm: boolean; setConfirm: (b: boolean) => void; amount?: number; label: string
}) {
  const plan = plans.find((x) => x.id === value.planId)
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 luxe:rounded-sm">
        <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">Membership dates change only if you turn this on and confirm.</p></div>
        <Switch checked={on} onCheckedChange={setOn} aria-label={label} />
      </div>
      {on && (
        <>
          <RenewalFields plans={plans} value={value} onChange={(v) => { onChange(v); setConfirm(false) }} />
          {plan && amount !== undefined && amount > 0 && plan.fee !== amount && <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">Heads up: {inr(amount)} is different from the {plan.name} fee of {inr(plan.fee)}.</p>}
          <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm luxe:rounded-sm">
            <Checkbox checked={confirm} onCheckedChange={(c) => setConfirm(!!c)} className="mt-0.5" />
            I've checked these dates. Create the new membership period.
          </label>
        </>
      )}
    </div>
  )
}

function ReviewDialog({ id, mode, setMode, onClose }: { id?: string; mode: "review" | "approve" | "reject"; setMode: (m: "review" | "approve" | "reject") => void; onClose: () => void }) {
  const { data: p, isLoading } = usePayment(id)
  const { data: plans = [] } = usePlans()
  const approve = useApprovePayment()
  const reject = useRejectPayment()
  const [renewOn, setRenewOn] = useState(true)
  const [renewal, setRenewal] = useState<MembershipInput>({ planId: "", startDate: "" })
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState("")
  const [err, setErr] = useState<string>()

  useEffect(() => {
    if (!p) return
    const plan = pickPlan(plans, p.amount, p.planId, p.latest?.planId)
    setRenewal({ planId: plan?.id ?? "", startDate: p.suggestedStart })
    setRenewOn(p.memberStatus !== "Deactivated")
    setConfirm(false)
    setReason("")
    setErr(undefined)
  }, [p?.id, plans.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const doApprove = async () => {
    if (!p) return
    setErr(undefined)
    try {
      await approve.mutateAsync({ id: p.id, renewal: renewOn ? { ...renewal, confirmed: true } : undefined })
      toast.success("Payment approved", { description: renewOn ? `Membership from ${fmtDate(renewal.startDate)}` : "Membership dates unchanged" })
      onClose()
    } catch (e) { setErr(errMsg(e, "Couldn't approve the payment")) }
  }
  const doReject = async () => {
    if (!p || reason.trim().length < 3) return
    setErr(undefined)
    try {
      await reject.mutateAsync({ id: p.id, reason: reason.trim() })
      toast("Payment rejected", { description: "The member will see your reason in their app" })
      onClose()
    } catch (e) { setErr(errMsg(e, "Couldn't reject the payment")) }
  }
  const busy = approve.isPending || reject.isPending

  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94svh] overflow-y-auto sm:max-w-2xl">
        {!p ? (
          <>
            <DialogHeader><DialogTitle>Payment</DialogTitle><DialogDescription>{isLoading ? "Loading…" : "Payment not found"}</DialogDescription></DialogHeader>
            {isLoading && <Skeleton className="h-64" />}
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="headline flex items-center gap-3 text-2xl">{inr(p.amount)} <StatusBadge status={p.status} /></DialogTitle>
              <DialogDescription>{p.memberName}{p.memberPhone && ` · ${displayPhone(p.memberPhone)}`}</DialogDescription>
            </DialogHeader>

            <div className="grid gap-5 sm:grid-cols-[1fr_14rem]">
              <dl className="grid h-fit grid-cols-2 gap-3 text-sm">
                {[
                  ["Method", methodLabel(p.method)], ["Reference / UTR", p.reference ?? "—"],
                  ["Payment date", fmtDate(p.paidAt)], [p.source === "owner" ? "Recorded" : "Sent", fmtDateTime(p.submittedAt)],
                  ["Plan chosen", p.planName ?? "—"], ["Current expiry", p.current ? `${fmtDate(p.current.endDate)} (${p.current.planName})` : "No plan"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-border p-3 luxe:rounded-sm"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 font-medium break-all">{v}</dd></div>
                ))}
                {p.note && <div className="col-span-2 rounded-lg border border-border p-3 luxe:rounded-sm"><dt className="text-xs text-muted-foreground">Note</dt><dd className="mt-0.5">{p.note}</dd></div>}
                {p.status !== "Pending" && (
                  <div className="col-span-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    {p.status} by {p.reviewedBy ?? "owner"} · {fmtDateTime(p.reviewedAt ?? undefined)}
                    {p.membershipId && <span className="mt-1 block text-success">Membership renewed with this payment</span>}
                    {p.rejectionReason && <span className="mt-1 block text-destructive">Reason: {p.rejectionReason}</span>}
                  </div>
                )}
              </dl>
              {p.source === "member" || p.hasProof ? <ProofImage path={p.hasProof ? `/payments/${p.id}/proof` : undefined} className="h-80 w-full sm:h-full sm:max-h-96" /> : null}
            </div>

            {p.status === "Pending" && (
              <>
                <div className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-xs text-warning">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  A screenshot can be edited. Check that the money actually arrived in your UPI app or bank statement before approving.
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-1 luxe:rounded-sm">
                  <button onClick={() => setMode("approve")} className={cn("h-9 rounded-lg text-sm font-medium luxe:rounded-sm", mode !== "reject" ? "bg-success/20 text-success" : "text-muted-foreground")}>Approve</button>
                  <button onClick={() => setMode("reject")} className={cn("h-9 rounded-lg text-sm font-medium luxe:rounded-sm", mode === "reject" ? "bg-destructive/20 text-destructive" : "text-muted-foreground")}>Reject</button>
                </div>

                {mode !== "reject" ? (
                  p.memberStatus === "Deactivated"
                    ? <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">This member is deactivated, so you can approve the payment but not renew. Reactivate them from Members to renew.</p>
                    : <RenewToggle label="Renew membership with this payment" on={renewOn} setOn={setRenewOn} plans={plans} value={renewal} onChange={setRenewal} confirm={confirm} setConfirm={setConfirm} amount={p.amount} />
                ) : (
                  <div className="grid gap-2">
                    <Label htmlFor="rej">Reason for rejecting <span className="text-destructive">*</span></Label>
                    <div className="flex flex-wrap gap-2">
                      {REJECT_REASONS.map((r) => (
                        <button key={r} onClick={() => setReason(r)} className="rounded-full border border-border px-3 py-1 text-xs hover:border-primary hover:text-primary">{r}</button>
                      ))}
                    </div>
                    <Textarea id="rej" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The member sees this in their app" />
                  </div>
                )}
              </>
            )}
            {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}

            <DialogFooter>
              <Button variant="outline" onClick={onClose}>Close</Button>
              {p.status === "Pending" && (mode === "reject"
                ? <Button variant="destructive" disabled={reason.trim().length < 3 || busy} onClick={doReject}>{reject.isPending && <Loader2 className="animate-spin" />} Reject payment</Button>
                : <Button className="font-semibold" disabled={busy || (renewOn && p.memberStatus !== "Deactivated" && (!renewal.planId || !confirm))} onClick={doApprove}>{approve.isPending ? <Loader2 className="animate-spin" /> : <Check />} {renewOn && p.memberStatus !== "Deactivated" ? "Approve & renew" : "Approve only"}</Button>)}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function RecordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: gym } = useGym()
  const { data: plans = [] } = usePlans()
  const recordPayment = useRecordPayment()
  const today = gym?.today ?? new Date().toISOString().slice(0, 10)
  const [search, setSearch] = useState("")
  const [debounced, setDebounced] = useState("")
  const [member, setMember] = useState<MemberListItem>()
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState<PayMethod>("Cash")
  const [paidAt, setPaidAt] = useState(today)
  const [reference, setReference] = useState("")
  const [note, setNote] = useState("")
  const [renewOn, setRenewOn] = useState(true)
  const [renewal, setRenewal] = useState<MembershipInput>({ planId: "", startDate: today })
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string>()

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 250); return () => clearTimeout(t) }, [search])
  const { data: found, isFetching } = useMembers({ search: debounced || undefined, status: undefined, sort: "name", limit: 10 })
  const matches = (found?.items ?? []).filter((m) => m.status !== "Deactivated").slice(0, 6)

  useEffect(() => {
    if (!open) return
    setSearch(""); setMember(undefined); setAmount(""); setMethod("Cash"); setPaidAt(today); setReference(""); setNote(""); setErr(undefined); setConfirm(false)
  }, [open, today])

  const choose = (m: MemberListItem) => {
    setMember(m)
    // Renew from the day after the latest period (next, else current) if it hasn't ended; else today.
    const latestEnd = m.next?.endDate ?? m.current?.endDate
    const plan = pickPlan(plans, undefined, m.current?.planId)
    setRenewal({ planId: plan?.id ?? "", startDate: latestEnd && latestEnd >= today ? shift(latestEnd, 1) : today })
    setAmount(String(plan?.fee ?? ""))
    setRenewOn(true)
    setConfirm(false)
  }
  // Keep the amount in step with the chosen plan while renewing.
  const onRenewal = (v: MembershipInput) => {
    const plan = plans.find((p) => p.id === v.planId)
    if (plan && v.planId !== renewal.planId) setAmount(String(plan.fee))
    setRenewal(v)
  }

  const amt = Number(amount)
  const valid = member && amt > 0 && paidAt && (!renewOn || (renewal.planId && confirm))

  const save = async () => {
    if (!member) return
    setErr(undefined)
    try {
      await recordPayment.mutateAsync({
        memberId: member.id, amount: amt, method, paidAt, reference: method === "Cash" ? null : reference.trim() || null, note: note.trim() || null,
        renewal: renewOn ? { ...renewal, confirmed: true } : undefined,
      })
      toast.success("Payment saved", { description: `${inr(amt)} · ${member.name}${renewOn ? ` · renewed from ${fmtDate(renewal.startDate)}` : ""}` })
      onOpenChange(false)
    } catch (e) { setErr(errMsg(e, "Couldn't save the payment")) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">Add payment</DialogTitle>
          <DialogDescription>For cash or UPI you received yourself. It's saved as approved.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {!member ? (
            <div className="grid gap-2">
              <Label htmlFor="rp-s">Member</Label>
              <div className="relative">
                <Input id="rp-s" autoFocus placeholder="Search name or mobile" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10" />
                {isFetching && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
              </div>
              <div className="grid gap-1">
                {matches.map((m) => (
                  <button key={m.id} onClick={() => choose(m)} className="flex items-center gap-3 rounded-lg p-2 text-left hover:bg-muted">
                    <Avatar className="size-8"><AvatarFallback className="text-xs">{initials(m.name)}</AvatarFallback></Avatar>
                    <span className="flex-1 text-sm">{m.name}<span className="block text-xs text-muted-foreground">{displayPhone(m.phone)}</span></span>
                    <StatusBadge status={m.membershipStatus} />
                  </button>
                ))}
                {found && matches.length === 0 && <p className="p-2 text-sm text-muted-foreground">No members found. Add them from the Members page first.</p>}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-lg border border-border p-3 luxe:rounded-sm">
              <Avatar className="size-9"><AvatarFallback className="bg-primary/12 text-xs text-primary">{initials(member.name)}</AvatarFallback></Avatar>
              <div className="flex-1 text-sm"><p className="font-medium">{member.name}</p><p className="text-xs text-muted-foreground">{member.current ? `${member.current.planName} · ends ${fmtDate(member.next?.endDate ?? member.current.endDate)}` : "No plan"}</p></div>
              <Button variant="ghost" size="sm" onClick={() => setMember(undefined)}>Change</Button>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="rp-a">Amount (₹)</Label>
              <div className="relative"><IndianRupee className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="rp-a" inputMode="numeric" className="h-10 pl-9" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} /></div>
            </div>
            <div className="grid gap-2"><Label htmlFor="rp-d">Payment date</Label><Input id="rp-d" type="date" max={today} className="h-10" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></div>
          </div>
          <div className="grid gap-2">
            <Label>Method</Label>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Method">
              {METHODS.map((mm) => (
                <button key={mm} type="button" role="radio" aria-checked={method === mm} onClick={() => setMethod(mm)} className={cn("h-10 rounded-lg border border-border text-sm luxe:rounded-sm", method === mm && "border-primary bg-primary/10 font-medium text-primary")}>{mm}</button>
              ))}
            </div>
          </div>
          {method !== "Cash" && <div className="grid gap-2"><Label htmlFor="rp-r">UPI reference / UTR <span className="font-normal text-muted-foreground">(optional)</span></Label><Input id="rp-r" className="h-10 font-mono uppercase" maxLength={40} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="12-digit UTR" /></div>}
          <div className="grid gap-2"><Label htmlFor="rp-n">Note <span className="font-normal text-muted-foreground">(optional)</span></Label><Input id="rp-n" className="h-10" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid half, rest next week" /></div>
          {member && (member.status === "Deactivated"
            ? null
            : <RenewToggle label="Also renew membership" on={renewOn} setOn={setRenewOn} plans={plans} value={renewal} onChange={onRenewal} confirm={confirm} setConfirm={setConfirm} amount={amt} />)}
          {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button className="font-semibold" disabled={!valid || recordPayment.isPending} onClick={save}>
            {recordPayment.isPending && <Loader2 className="animate-spin" />} Save payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const shift = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
