import { Check, Copy, ImagePlus, IndianRupee, Loader2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { brand } from "@/config/brand"
import { ApiError } from "@/lib/api"
import { inr, planDuration } from "@/lib/format"
import { usePlans, useSubmitPayment } from "@/lib/queries"
import { cn } from "@/lib/utils"

/** Shrinks a phone screenshot to ≤1280px JPEG (~100–250 KB) before upload. */
async function compress(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That file isn't an image we can read. Choose a JPG or PNG screenshot.") })
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const q of [0.82, 0.7, 0.55]) {
    const url = canvas.toDataURL("image/jpeg", q)
    if (url.length * 0.75 < 1_400_000) return url
  }
  throw new Error("That screenshot is too large. Try cropping it.")
}

export function SubmitPaymentDialog({ open, onOpenChange, today, defaultPlanId }: { open: boolean; onOpenChange: (o: boolean) => void; today: string; defaultPlanId?: string }) {
  const { data: plans = [] } = usePlans()
  const submit = useSubmitPayment()
  const fileRef = useRef<HTMLInputElement>(null)
  const [planId, setPlanId] = useState("")
  const [amount, setAmount] = useState("")
  const [paidAt, setPaidAt] = useState(today)
  const [reference, setReference] = useState("")
  const [proof, setProof] = useState<string>()
  const [reading, setReading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState<string>()

  useEffect(() => {
    if (!open) return
    const plan = plans.find((p) => p.id === defaultPlanId) ?? plans[0]
    setPlanId(plan?.id ?? ""); setAmount(plan ? String(plan.fee) : ""); setPaidAt(today); setReference(""); setProof(undefined); setErr(undefined)
  }, [open, plans.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (f?: File) => {
    if (!f) return
    setErr(undefined); setReading(true)
    try { setProof(await compress(f)) } catch (e) { setErr((e as Error).message) } finally { setReading(false); if (fileRef.current) fileRef.current.value = "" }
  }
  const copyUpi = async () => {
    try { await navigator.clipboard.writeText(brand.upi.id); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
  }
  const amt = Number(amount)
  const upiLink = `upi://pay?pa=${encodeURIComponent(brand.upi.id)}&pn=${encodeURIComponent(brand.upi.payee)}&cu=INR${amt > 0 ? `&am=${amt}` : ""}`

  const send = async () => {
    if (!proof || amt <= 0) return
    setErr(undefined)
    try {
      await submit.mutateAsync({ amount: amt, paidAt, reference: reference.trim() || null, planId: planId || null, proof })
      toast.success("Sent to the gym", { description: "You'll see it here once the owner checks it." })
      onOpenChange(false)
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't send. Check your internet and try again.") }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">Submit payment</DialogTitle>
          <DialogDescription>Pay by UPI, then upload the screenshot. The gym renews your plan after checking it.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {/* 1. Pay */}
          <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/30 p-3 luxe:rounded-sm">
            <img src={brand.upi.qr} alt="Gym UPI QR code" className="size-28 shrink-0 rounded-lg bg-white p-1" />
            <div className="min-w-0 text-sm">
              <p className="text-xs text-muted-foreground">1. Scan or pay to</p>
              <p className="font-semibold">{brand.upi.payee}</p>
              <button type="button" onClick={copyUpi} className="mt-1 flex items-center gap-1.5 font-mono text-xs text-primary">
                {brand.upi.id} {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </button>
              <a href={upiLink} className="mt-2 inline-block rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground sm:hidden">Open UPI app</a>
            </div>
          </div>

          {/* 2. Details */}
          <div className="grid gap-2">
            <Label>Plan</Label>
            <Select value={planId} onValueChange={(v) => { setPlanId(v); const p = plans.find((x) => x.id === v); if (p) setAmount(String(p.fee)) }}>
              <SelectTrigger className="h-11 w-full"><SelectValue placeholder="Choose plan" /></SelectTrigger>
              <SelectContent>{plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} · {inr(p.fee)} · {planDuration(p.durationValue, p.durationUnit)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="sp-a">Amount paid</Label>
              <div className="relative"><IndianRupee className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="sp-a" inputMode="numeric" className="h-11 pl-9" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} /></div>
            </div>
            <div className="grid gap-2"><Label htmlFor="sp-d">Paid on</Label><Input id="sp-d" type="date" max={today} className="h-11" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="sp-r">UPI reference / UTR <span className="font-normal text-muted-foreground">(optional, helps the gym find it)</span></Label>
            <Input id="sp-r" className="h-11 font-mono uppercase" maxLength={40} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="12-digit number in your UPI app" />
          </div>

          {/* 3. Screenshot */}
          <div className="grid gap-2">
            <Label>2. Payment screenshot <span className="text-destructive">*</span></Label>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            {proof ? (
              <div className="relative">
                <img src={proof} alt="Your screenshot" className="max-h-64 w-full rounded-xl border border-border bg-black object-contain" />
                <button type="button" onClick={() => setProof(undefined)} className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/70 text-white" aria-label="Remove screenshot"><X className="size-4" /></button>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} disabled={reading} className={cn("flex h-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-sm text-muted-foreground hover:border-primary hover:text-primary")}>
                {reading ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
                {reading ? "Preparing…" : "Choose screenshot"}
              </button>
            )}
          </div>
          {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button className="font-semibold" disabled={!proof || amt <= 0 || !paidAt || submit.isPending} onClick={send}>
            {submit.isPending && <Loader2 className="animate-spin" />} Send to gym
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
