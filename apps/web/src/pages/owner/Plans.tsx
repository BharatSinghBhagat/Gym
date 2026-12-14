import { Info, Loader2, Pencil, Plus, Users } from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { PageHeader } from "@/components/app/common"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ApiError } from "@/lib/api"
import { inr, planDuration } from "@/lib/format"
import { usePlans, useSavePlan, useSetPlanStatus } from "@/lib/queries"
import type { Plan } from "@/lib/types"
import { cn } from "@/lib/utils"

export default function Plans() {
  const { data: plans, isLoading } = usePlans()
  const setStatus = useSetPlanStatus()
  const [editing, setEditing] = useState<Plan | "new" | null>(null)

  return (
    <>
      <PageHeader title="Membership plans" sub="Plans you offer. Members are assigned a plan when added or renewed." actions={<Button className="h-10 font-semibold" onClick={() => setEditing("new")}><Plus /> New plan</Button>} />
      <div className="mb-5 flex items-start gap-2 rounded-xl border border-info/30 bg-info/8 p-4 text-sm text-info luxe:rounded-sm">
        <Info className="mt-0.5 size-4 shrink-0" />
        Editing a plan never changes existing memberships — each membership keeps a snapshot of the price and duration agreed at the time.
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
        {plans?.map((p, i) => (
          <motion.div key={p.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className={cn("flex flex-col rounded-2xl border bg-card p-5 transition-colors luxe:rounded-sm", p.active ? "border-border hover:border-primary/40" : "border-dashed border-border opacity-70")}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="headline text-2xl">{p.name}</h3>
                <p className="text-sm text-muted-foreground">{planDuration(p.durationValue, p.durationUnit)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs", p.active ? "text-success" : "text-muted-foreground")}>{p.active ? "Active" : "Inactive"}</span>
                <Switch
                  checked={p.active}
                  disabled={setStatus.isPending}
                  onCheckedChange={async (c) => {
                    try { await setStatus.mutateAsync({ id: p.id, active: c }); toast.success(`${p.name} ${c ? "activated" : "deactivated"}`) }
                    catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't update plan") }
                  }}
                  aria-label={`Toggle ${p.name}`}
                />
              </div>
            </div>
            <p className="headline mt-5 text-4xl">{inr(p.fee)}</p>
            <p className="mt-2 flex-1 text-sm text-muted-foreground">{p.description}</p>
            <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Users className="size-4" /> {p.activeMemberships} active</span>
              <Button variant="outline" size="sm" onClick={() => setEditing(p)}><Pencil /> Edit</Button>
            </div>
          </motion.div>
        ))}
        {plans?.length === 0 && <p className="text-sm text-muted-foreground">No plans yet — create your first one.</p>}
      </div>
      <PlanDialog plan={editing} onClose={() => setEditing(null)} />
    </>
  )
}

function PlanDialog({ plan, onClose }: { plan: Plan | "new" | null; onClose: () => void }) {
  const save = useSavePlan()
  const [name, setName] = useState("")
  const [value, setValue] = useState("1")
  const [unit, setUnit] = useState<"days" | "months">("months")
  const [fee, setFee] = useState("")
  const [desc, setDesc] = useState("")
  const [err, setErr] = useState<string>()
  useEffect(() => {
    if (!plan) return
    setErr(undefined)
    if (plan === "new") { setName(""); setValue("1"); setUnit("months"); setFee(""); setDesc("") }
    else { setName(plan.name); setValue(String(plan.durationValue)); setUnit(plan.durationUnit); setFee(String(plan.fee)); setDesc(plan.description ?? "") }
  }, [plan])
  const valid = name.trim().length >= 2 && Number(value) > 0 && Number(fee) > 0
  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">{plan === "new" ? "New plan" : "Edit plan"}</DialogTitle>
          <DialogDescription>{plan !== "new" ? "Changes apply to new memberships only." : "Members can be assigned this plan right away."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="pn">Plan name</Label><Input id="pn" className="h-10" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Quarterly" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2"><Label htmlFor="pd">Duration</Label><Input id="pd" type="number" min={1} className="h-10" value={value} onChange={(e) => setValue(e.target.value)} /></div>
            <div className="grid gap-2"><Label>Unit</Label>
              <Select value={unit} onValueChange={(v) => setUnit(v as "days" | "months")}><SelectTrigger className="h-10 w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="months">Months</SelectItem><SelectItem value="days">Days</SelectItem></SelectContent></Select>
            </div>
          </div>
          <div className="grid gap-2"><Label htmlFor="pf">Fee (₹)</Label><Input id="pf" inputMode="numeric" className="h-10" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ""))} /></div>
          <div className="grid gap-2"><Label htmlFor="pde">Description <span className="text-muted-foreground">(optional)</span></Label><Textarea id="pde" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
          {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="font-semibold" disabled={!valid || save.isPending} onClick={async () => {
            try {
              await save.mutateAsync({ id: plan !== "new" ? plan?.id : undefined, name: name.trim(), durationValue: Number(value), durationUnit: unit, fee: Number(fee), description: desc.trim() || null })
              toast.success(plan === "new" ? "Plan created" : "Plan updated")
              onClose()
            } catch (e) {
              setErr(e instanceof ApiError ? e.message : "Couldn't save the plan")
            }
          }}>{save.isPending && <Loader2 className="animate-spin" />} Save plan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
