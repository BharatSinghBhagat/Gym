import type { ColumnDef } from "@tanstack/react-table"
import { AlertTriangle, CalendarPlus, Eye, EyeOff, KeyRound, MoreHorizontal, Pencil, Receipt, RotateCcw, Search, SlidersHorizontal, UserPlus, UserX, X } from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { PageHeader } from "@/components/app/common"
import { DataGrid, useUrlState, type SortState } from "@/components/app/DataGrid"
import { InviteDialog, ResetLoginDialog } from "@/components/app/Invite"
import { AddMemberDialog, DeactivateDialog, displayPhone, EditMemberDialog, MemberSheet, RenewDialog } from "@/components/app/MemberDialogs"
import { StatusBadge } from "@/components/app/StatusBadge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ApiError } from "@/lib/api"
import { fmtDate } from "@/lib/dates"
import { initials } from "@/lib/format"
import { useMembers, usePlans } from "@/lib/queries"
import type { MemberListItem } from "@/lib/types"
import { cn } from "@/lib/utils"

const maskE164 = (p: string) => `+91 ${p.slice(3, 5)}••• ••${p.slice(10)}`

const FILTERS = {
  ms: { label: "Membership", api: "membershipStatus", options: [["Active", "Active"], ["Upcoming", "Upcoming"], ["Expired", "Expired"], ["None", "No plan"]] },
  status: { label: "Account", api: "status", options: [["Invited", "Invited"], ["Active", "Signed in"], ["Deactivated", "Deactivated"]] },
  expiry: { label: "Expiry", api: "expiry", options: [["today", "Expires today"], ["7d", "Next 7 days"], ["30d", "Next 30 days"], ["past", "Already expired"]] },
  joined: { label: "Joined", api: "joined", options: [["30d", "Last 30 days"], ["90d", "Last 90 days"], ["365d", "Last 12 months"], ["older", "Over a year ago"]] },
} as const
type FilterKey = keyof typeof FILTERS
const SORTS = [
  ["name", "Name (A–Z)"], ["-name", "Name (Z–A)"], ["expiry", "Expiry (soonest)"], ["-expiry", "Expiry (latest)"],
  ["-joined", "Newest members"], ["joined", "Oldest members"],
] as const

export default function Members() {
  const [params, setParams] = useSearchParams()
  const { get, set } = useUrlState(params, setParams)
  const { data: plans = [] } = usePlans()
  const [showFull, setShowFull] = useState(false)
  const [view, setView] = useState<{ id?: string; tab?: string }>({})
  const [edit, setEdit] = useState<string>()
  const [deact, setDeact] = useState<{ id: string; name: string; status: string }>()
  const [invite, setInvite] = useState<{ id: string; name: string; phone: string }>()
  const [resetLogin, setResetLogin] = useState<{ id: string; name: string; phone: string }>()

  const q = get("q"), plan = get("plan", "all")
  const sortRaw = get("sort", "name")
  const sort: SortState = { key: sortRaw.replace("-", ""), dir: sortRaw.startsWith("-") ? "desc" : "asc" }
  const page = Number(get("page", "1")) || 1
  const size = Number(get("size", "10")) || 10
  const renewId = get("renew") || undefined
  const addOpen = get("add") === "1"

  // Debounce typing → URL (→ API) so we don't query on every keystroke
  const [searchInput, setSearchInput] = useState(q)
  useEffect(() => setSearchInput(q), [q])
  useEffect(() => {
    if (searchInput === q) return
    const t = setTimeout(() => set({ q: searchInput }), 300)
    return () => clearTimeout(t)
  }, [searchInput]) // eslint-disable-line react-hooks/exhaustive-deps

  const query = {
    search: q || undefined,
    membershipStatus: get("ms") || undefined,
    status: get("status") || undefined,
    expiry: get("expiry") || undefined,
    joined: get("joined") || undefined,
    planId: plan !== "all" ? plan : undefined,
    sort: sortRaw,
    page,
    limit: size,
  }
  const { data, isLoading, isFetching, error, refetch } = useMembers(query)
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const activeFilters = (Object.keys(FILTERS) as FilterKey[]).filter((k) => get(k)).length + (plan !== "all" ? 1 : 0)
  const reset = () => { setSearchInput(""); setParams(new URLSearchParams(size !== 10 ? { size: String(size) } : {}), { replace: true }) }

  const act: RowActionHandlers = {
    view: (id, tab = "overview") => setView({ id, tab }),
    edit: setEdit,
    renew: (id) => set({ renew: id }, false),
    deactivate: (m) => setDeact(m),
    invite: (m) => setInvite(m),
    resetLogin: (m) => setResetLogin(m),
  }

  const columns: ColumnDef<MemberListItem>[] = [
    {
      id: "member", header: "Member", meta: { sortKey: "name" },
      cell: ({ row: { original: r } }) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-9"><AvatarFallback className={cn("text-xs font-semibold", r.status === "Deactivated" ? "opacity-50" : "bg-primary/12 text-primary")}>{initials(r.name)}</AvatarFallback></Avatar>
          <div className="min-w-0">
            <p className={cn("truncate font-medium", r.status === "Deactivated" && "text-muted-foreground line-through")}>{r.name}</p>
            <p className="text-xs text-muted-foreground">Joined {fmtDate(r.joinedAt)}{r.status !== "Active" ? ` · ${r.status}` : ""}</p>
          </div>
        </div>
      ),
    },
    { id: "mobile", header: "Mobile", cell: ({ row: { original: r } }) => <span className="font-mono text-sm tabular-nums">{showFull ? displayPhone(r.phone) : maskE164(r.phone)}</span> },
    { id: "plan", header: "Plan", cell: ({ row: { original: r } }) => r.current?.planName ?? <span className="text-muted-foreground">—</span> },
    {
      id: "expiry", header: "Expiry", meta: { sortKey: "expiry" },
      cell: ({ row: { original: r } }) => r.current ? (
        <div>
          <p className="tabular-nums">{fmtDate(r.current.endDate)}</p>
          <p className={cn("text-xs", r.daysLeft! < 0 ? "text-destructive" : r.daysLeft! <= 7 ? "text-warning" : "text-muted-foreground")}>
            {r.membershipStatus === "Upcoming" ? `starts ${fmtDate(r.current.startDate)}` : r.daysLeft! < 0 ? `${-r.daysLeft!}d ago` : r.daysLeft === 0 ? "today" : `${r.daysLeft}d left`}
            {r.next && " · renewed"}
          </p>
        </div>
      ) : "—",
    },
    { id: "status", header: "Membership", cell: ({ row: { original: r } }) => <StatusBadge status={r.membershipStatus} /> },
    {
      id: "payment",
      header: () => <Tooltip><TooltipTrigger className="uppercase underline decoration-dotted underline-offset-4">Payment</TooltipTrigger><TooltipContent>Paid: this period has an approved payment · Pending: a screenshot is waiting for you · Unpaid: no payment recorded for this period</TooltipContent></Tooltip>,
      cell: ({ row: { original: r } }) => r.paymentStatus ? <Link to={r.paymentStatus === "Pending" ? "/owner/payments?status=Pending" : `/owner/payments?q=${encodeURIComponent(r.name)}`} onClick={(e) => e.stopPropagation()}><StatusBadge status={r.paymentStatus} /></Link> : <span className="text-muted-foreground">—</span>,
    },
    { id: "actions", header: () => <span className="sr-only">Actions</span>, meta: { className: "w-12 text-right" }, cell: ({ row: { original: r } }) => <RowActions r={r} on={act} /> },
  ]

  const filterControls = (stack = false) => (
    <>
      {(Object.keys(FILTERS) as FilterKey[]).map((k) => (
        <div key={k} className={cn(stack && "grid gap-2")}>
          {stack && <Label>{FILTERS[k].label}</Label>}
          <Select value={get(k, "all")} onValueChange={(v) => set({ [k]: v })}>
            <SelectTrigger className={cn("h-9", stack ? "h-11 w-full" : "w-auto min-w-34", get(k) && "border-primary/60 text-primary")} aria-label={FILTERS[k].label}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{stack ? "Any" : `${FILTERS[k].label}: All`}</SelectItem>
              {FILTERS[k].options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ))}
      <div className={cn(stack && "grid gap-2")}>
        {stack && <Label>Plan</Label>}
        <Select value={plan} onValueChange={(v) => set({ plan: v })}>
          <SelectTrigger className={cn("h-9", stack ? "h-11 w-full" : "w-auto min-w-30", plan !== "all" && "border-primary/60 text-primary")} aria-label="Plan"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{stack ? "Any" : "Plan: All"}</SelectItem>
            {plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{!p.active && " (inactive)"}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </>
  )

  const optionLabel = (k: FilterKey, v: string) => (FILTERS[k].options as readonly (readonly [string, string])[]).find((o) => o[0] === v)?.[1] ?? v

  return (
    <>
      <PageHeader
        title={get("expiry") === "7d" ? "Expiry tracker" : "Members"}
        sub={data ? `${total} ${activeFilters || q ? "matching" : "members"}` : " "}
        actions={<Button className="h-10 font-semibold" onClick={() => set({ add: 1 }, false)}><UserPlus /> Add member</Button>}
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name or mobile…" className="h-10 pl-9" aria-label="Search members" />
            {searchInput && <button onClick={() => { setSearchInput(""); set({ q: "" }) }} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="size-4" /></button>}
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="h-10 lg:hidden"><SlidersHorizontal /> Filters{activeFilters > 0 && <span className="rounded-full bg-primary px-1.5 text-[0.7rem] font-bold text-primary-foreground">{activeFilters}</span>}</Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto rounded-t-2xl">
              <SheetHeader><SheetTitle>Filter & sort</SheetTitle></SheetHeader>
              <div className="grid gap-4 px-4">
                {filterControls(true)}
                <div className="grid gap-2">
                  <Label>Sort by</Label>
                  <Select value={sortRaw} onValueChange={(v) => set({ sort: v })}>
                    <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{SORTS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <SheetFooter className="flex-row">
                <Button variant="outline" className="h-11 flex-1" onClick={reset}>Reset</Button>
                <SheetTrigger asChild><Button className="h-11 flex-1 font-semibold">Show {total} results</Button></SheetTrigger>
              </SheetFooter>
            </SheetContent>
          </Sheet>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon-lg" className="h-10 w-10" onClick={() => setShowFull((s) => !s)} aria-label={showFull ? "Mask mobile numbers" : "Show full mobile numbers"}>
                {showFull ? <EyeOff /> : <Eye />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{showFull ? "Mask numbers" : "Show full numbers"}</TooltipContent>
          </Tooltip>
        </div>
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          {filterControls()}
          {(activeFilters > 0 || q) && <Button variant="ghost" className="h-9 text-muted-foreground" onClick={reset}><RotateCcw /> Reset filters</Button>}
        </div>
        {activeFilters > 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:hidden [scrollbar-width:none]">
            {(Object.keys(FILTERS) as FilterKey[]).filter((k) => get(k)).map((k) => (
              <button key={k} onClick={() => set({ [k]: "all" })} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary">
                {optionLabel(k, get(k))} <X className="size-3" />
              </button>
            ))}
            {plan !== "all" && (
              <button onClick={() => set({ plan: "all" })} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary">
                {plans.find((p) => p.id === plan)?.name ?? "Plan"} <X className="size-3" />
              </button>
            )}
            <button onClick={reset} className="h-8 shrink-0 px-2 text-xs text-muted-foreground">Clear all</button>
          </div>
        )}
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-10 text-center luxe:rounded-sm">
          <AlertTriangle className="size-8 text-destructive" />
          <p className="font-medium">Couldn't load members</p>
          <p className="text-sm text-muted-foreground">{error instanceof ApiError ? error.message : "Unexpected error"}</p>
          <Button variant="outline" onClick={() => refetch()}>Retry</Button>
        </div>
      ) : (
        <div className={cn("transition-opacity", isFetching && !isLoading && "opacity-60")}>
          <DataGrid
            columns={columns}
            data={items}
            total={total}
            page={page}
            size={size}
            sort={sort}
            onSort={(s) => set({ sort: s.dir === "desc" ? `-${s.key}` : s.key }, false)}
            onPage={(p) => set({ page: p }, false)}
            onSize={(s) => set({ size: s })}
            loading={isLoading}
            getRowId={(r) => r.id}
            onRowClick={(r) => setView({ id: r.id })}
            emptyTitle={q || activeFilters ? "No members match" : "No members yet"}
            emptyText={q || activeFilters ? "Try a different search or clear the filters." : "Add your first member — they'll sign in with their mobile number."}
            emptyAction={q || activeFilters ? <Button variant="outline" onClick={reset}><RotateCcw /> Reset filters</Button> : <Button onClick={() => set({ add: 1 }, false)}><UserPlus /> Add member</Button>}
            renderMobile={(r) => (
              <div className="flex items-center gap-3 p-4 active:bg-muted/40" onClick={() => setView({ id: r.id })}>
                <Avatar className="size-11"><AvatarFallback className="bg-primary/12 text-sm font-semibold text-primary">{initials(r.name)}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate font-medium", r.status === "Deactivated" && "text-muted-foreground line-through")}>{r.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.current?.planName ?? "No plan"} · {r.current ? (r.daysLeft! < 0 ? `expired ${fmtDate(r.current.endDate)}` : `ends ${fmtDate(r.current.endDate)}`) : "—"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <StatusBadge status={r.membershipStatus} />
                    {r.status !== "Active" && <StatusBadge status={r.status} />}
                  </div>
                </div>
                <div onClick={(e) => e.stopPropagation()}><RowActions r={r} on={act} /></div>
              </div>
            )}
          />
        </div>
      )}

      <AddMemberDialog open={addOpen} onOpenChange={(o) => !o && set({ add: undefined }, false)} />
      <RenewDialog memberId={renewId} onOpenChange={(o) => !o && set({ renew: undefined }, false)} />
      <EditMemberDialog memberId={edit} onOpenChange={(o) => !o && setEdit(undefined)} />
      <DeactivateDialog member={deact} onOpenChange={(o) => !o && setDeact(undefined)} />
      <InviteDialog member={invite} onOpenChange={(o) => !o && setInvite(undefined)} />
      <ResetLoginDialog member={resetLogin} onOpenChange={(o) => !o && setResetLogin(undefined)} />
      <MemberSheet
        memberId={view.id}
        tab={view.tab}
        onOpenChange={(o) => !o && setView({})}
        onAction={(a, m) => { setView({}); if (a === "renew") set({ renew: m.id }, false); if (a === "edit") setEdit(m.id); if (a === "deactivate") setDeact(m); if (a === "invite") setInvite(m); if (a === "resetLogin") setResetLogin(m) }}
      />
    </>
  )
}

interface RowActionHandlers {
  view: (id: string, tab?: string) => void
  edit: (id: string) => void
  renew: (id: string) => void
  deactivate: (m: { id: string; name: string; status: string }) => void
  invite: (m: { id: string; name: string; phone: string }) => void
  resetLogin: (m: { id: string; name: string; phone: string }) => void
}

function RowActions({ r, on }: { r: MemberListItem; on: RowActionHandlers }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`} onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => on.view(r.id)}><Eye /> View</DropdownMenuItem>
        <DropdownMenuItem onClick={() => on.edit(r.id)}><Pencil /> Edit</DropdownMenuItem>
        <DropdownMenuItem onClick={() => on.renew(r.id)}><CalendarPlus /> Renew</DropdownMenuItem>
        <DropdownMenuItem onClick={() => on.view(r.id, "history")}><Receipt /> Membership history</DropdownMenuItem>
        {!r.linked && r.status !== "Deactivated" && <DropdownMenuItem onClick={() => on.invite(r)}><KeyRound /> Send app invite</DropdownMenuItem>}
        {r.linked && r.status !== "Deactivated" && <DropdownMenuItem onClick={() => on.resetLogin(r)}><RotateCcw /> Reset app login</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => on.deactivate(r)}><UserX /> {r.status === "Deactivated" ? "Reactivate" : "Deactivate"}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
