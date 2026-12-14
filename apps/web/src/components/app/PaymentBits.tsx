import { FileImage, Loader2, ZoomIn } from "lucide-react"
import { useState } from "react"
import { StatusBadge } from "@/components/app/StatusBadge"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { fmtDate, fmtDateTime } from "@/lib/dates"
import { inr } from "@/lib/format"
import { useProof } from "@/lib/queries"
import type { PaymentItem } from "@/lib/types"
import { cn } from "@/lib/utils"

export const methodLabel = (m: PaymentItem["method"]) => (m === "UPI" ? "UPI" : m)

/** Private screenshot, loaded with the user's token. Tap to view full size. */
export function ProofImage({ path, className }: { path?: string; className?: string }) {
  const { data: url, isLoading, error } = useProof(path)
  const [zoom, setZoom] = useState(false)
  if (!path) {
    return <div className={cn("grid place-items-center rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground", className)}><span><FileImage className="mx-auto mb-1 size-5" />No screenshot</span></div>
  }
  if (isLoading) return <div className={cn("grid place-items-center rounded-2xl border border-border bg-muted/40", className)}><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
  if (error || !url) return <div className={cn("grid place-items-center rounded-2xl border border-destructive/40 p-3 text-center text-xs text-destructive", className)}>Couldn't load the screenshot</div>
  return (
    <>
      <button type="button" onClick={() => setZoom(true)} className={cn("group relative overflow-hidden rounded-2xl border border-border bg-black", className)} aria-label="View screenshot full size">
        <img src={url} alt="Payment screenshot" className="size-full object-contain" />
        <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-black/70 text-white opacity-80 group-hover:opacity-100"><ZoomIn className="size-4" /></span>
      </button>
      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-h-[96svh] overflow-auto p-2 sm:max-w-xl">
          <DialogTitle className="sr-only">Payment screenshot</DialogTitle>
          <img src={url} alt="Payment screenshot" className="w-full rounded-lg" />
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Compact payment line used in the member sheet and the member portal. */
export function PaymentLine({ p, extra }: { p: PaymentItem; extra?: React.ReactNode }) {
  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-left luxe:rounded-sm">
      <div className="min-w-0">
        <p className="font-semibold tabular-nums">{inr(p.amount)} <span className="text-sm font-normal text-muted-foreground">· {methodLabel(p.method)}{p.planName ? ` · ${p.planName}` : ""}</span></p>
        <p className="truncate text-xs text-muted-foreground">Paid {fmtDate(p.paidAt)}{p.reference ? ` · Ref ${p.reference}` : ""} · sent {fmtDateTime(p.submittedAt)}</p>
        {p.status === "Rejected" && p.rejectionReason && <p className="mt-1 text-xs text-destructive">Reason: {p.rejectionReason}</p>}
        {extra}
      </div>
      <StatusBadge status={p.status} />
    </div>
  )
}

/** "View screenshot" link that only fetches the image when tapped. */
export function ProofToggle({ path }: { path: string }) {
  const [show, setShow] = useState(false)
  return show
    ? <ProofImage path={path} className="mt-2 h-56 w-full" />
    : <button type="button" onClick={() => setShow(true)} className="mt-2 text-xs text-primary hover:underline">View screenshot</button>
}
