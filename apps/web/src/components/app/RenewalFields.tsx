import { ArrowRight, CalendarRange } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { computeEndDate, fmtDate } from "@/lib/dates"
import { inr, planDuration } from "@/lib/format"
import type { MembershipInput } from "@/lib/queries"
import type { Plan } from "@/lib/types"

/** Plan + start date picker with a live preview of the resulting dates. Owner always sees dates before confirming. */
export function RenewalFields({ value, onChange, hint, plans }: { value: MembershipInput; onChange: (v: MembershipInput) => void; hint?: string; plans: Pick<Plan, "id" | "name" | "durationValue" | "durationUnit" | "fee" | "active">[] }) {
  const plan = plans.find((p) => p.id === value.planId)
  const end = plan
    ? value.customDays
      ? computeEndDate(value.startDate, value.customDays, "days")
      : computeEndDate(value.startDate, plan.durationValue, plan.durationUnit)
    : undefined

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label>Plan</Label>
          <Select value={value.planId} onValueChange={(planId) => onChange({ ...value, planId })}>
            <SelectTrigger className="h-10 w-full"><SelectValue placeholder="Choose plan" /></SelectTrigger>
            <SelectContent>
              {plans.filter((p) => p.active).map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.name} · {inr(p.fee)} · {planDuration(p.durationValue, p.durationUnit)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rs">Start date</Label>
          <Input id="rs" type="date" className="h-10" value={value.startDate} onChange={(e) => e.target.value && onChange({ ...value, startDate: e.target.value })} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 luxe:rounded-sm">
        <div>
          <p className="text-sm font-medium">Custom duration</p>
          <p className="text-xs text-muted-foreground">Override the plan length (e.g. 45-day trial)</p>
        </div>
        <div className="flex items-center gap-2">
          {value.customDays !== undefined && (
            <Input aria-label="Custom days" type="number" min={1} max={730} className="h-9 w-20" value={value.customDays} onChange={(e) => onChange({ ...value, customDays: Math.max(1, Number(e.target.value) || 1) })} />
          )}
          <Switch checked={value.customDays !== undefined} onCheckedChange={(c) => onChange({ ...value, customDays: c ? 30 : undefined })} aria-label="Use custom duration" />
        </div>
      </div>
      {plan && end && (
        <div className="rounded-xl border border-primary/40 bg-primary/8 p-4 luxe:rounded-sm">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-primary uppercase"><CalendarRange className="size-4" /> New membership period</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold">
            {fmtDate(value.startDate)} <ArrowRight className="size-4 text-muted-foreground" /> {fmtDate(end)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {plan.name} snapshot: {inr(plan.fee)}{value.customDays ? ` · ${value.customDays} days` : ` · ${planDuration(plan.durationValue, plan.durationUnit)}`} · end date inclusive
          </p>
          {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
        </div>
      )}
    </div>
  )
}
