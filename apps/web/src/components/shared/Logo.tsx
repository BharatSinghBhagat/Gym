import { brand } from "@/config/brand"
import { cn } from "@/lib/utils"

/**
 * Alpha Fitness Club logo.
 * - default: AFC emblem + "ALPHA / FITNESS CLUB" wordmark (navbar, app shells)
 * - compact: emblem only
 * - full: the complete original logo artwork (footer, hero)
 */
export function Logo({ className, compact, full }: { className?: string; compact?: boolean; full?: boolean }) {
  if (full) return <img src="/images/logo-full.webp" alt={brand.fullName} className={cn("h-auto w-56", className)} />
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <img src="/images/logo-mark.webp" alt={compact ? brand.fullName : ""} className="h-9 w-auto shrink-0" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-metal font-[Anton] text-2xl tracking-wide uppercase">{brand.name}</span>
          <span className="mt-0.5 text-[0.55rem] font-semibold tracking-[0.38em] text-flame uppercase">Fitness Club</span>
        </span>
      )}
    </span>
  )
}
