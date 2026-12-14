import { Crown, Zap } from "lucide-react"
import { motion } from "motion/react"
import { THEMES, useTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const ICON = { bold: Zap, luxe: Crown } as const

/** Segmented switch between the two visual themes. */
export function ThemeToggle({ className, showLabels = false }: { className?: string; showLabels?: boolean }) {
  const { theme, setTheme } = useTheme()
  return (
    <div
      role="radiogroup"
      aria-label="Visual theme"
      className={cn("relative flex items-center rounded-full border border-border bg-background/60 p-1 backdrop-blur", className)}
    >
      {THEMES.map((t) => {
        const Icon = ICON[t.id]
        const active = theme === t.id
        return (
          <Tooltip key={t.id}>
            <TooltipTrigger asChild>
              <button
                role="radio"
                aria-checked={active}
                aria-label={t.label}
                onClick={() => setTheme(t.id)}
                className={cn(
                  "relative z-10 flex h-7 flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap transition-colors",
                  active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId={`theme-pill-${showLabels ? "l" : "s"}`}
                    className="absolute inset-0 -z-10 rounded-full bg-primary"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                )}
                <Icon className="size-3.5" />
                {showLabels && <span>{t.label}</span>}
              </button>
            </TooltipTrigger>
            <TooltipContent>{t.label} — {t.hint}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
