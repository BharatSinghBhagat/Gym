import { AlertCircle, CheckCircle2, CircleDashed, Clock3, Eye, Send, XCircle } from "lucide-react"
import type { MemberPaymentStatus, MembershipStatus, MessageStatus, PaymentReviewStatus } from "@/data/types"
import { cn } from "@/lib/utils"

type Tone = "success" | "warning" | "danger" | "info" | "muted"
const TONE: Record<Tone, string> = {
  success: "bg-success/12 text-success ring-success/25",
  warning: "bg-warning/12 text-warning ring-warning/25",
  danger: "bg-destructive/12 text-destructive ring-destructive/25",
  info: "bg-info/12 text-info ring-info/25",
  muted: "bg-muted text-muted-foreground ring-border",
}
const ICON = { success: CheckCircle2, warning: Clock3, danger: XCircle, info: CircleDashed, muted: AlertCircle }

const MAP: Record<string, Tone> = {
  Active: "success", Paid: "success", Approved: "success", Delivered: "success", Read: "success",
  Pending: "warning", "Expiring": "warning", Queued: "warning", Invited: "info",
  Expired: "danger", Rejected: "danger", Failed: "danger", Unpaid: "danger", Deactivated: "muted",
  Upcoming: "info", Sent: "info", None: "muted",
}

/** Status pill — always icon + label, never colour alone. */
export function StatusBadge({
  status,
  className,
}: {
  status: MembershipStatus | MemberPaymentStatus | PaymentReviewStatus | MessageStatus | "Invited" | "Deactivated" | "None" | "Expiring"
  className?: string
}) {
  const tone = MAP[status] ?? "muted"
  const Icon = status === "Read" ? Eye : status === "Sent" ? Send : ICON[tone]
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONE[tone], className)}>
      <Icon className="size-3.5" aria-hidden />
      {status === "None" ? "No plan" : status}
    </span>
  )
}
