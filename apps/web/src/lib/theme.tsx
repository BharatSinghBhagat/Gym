import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"

export type ThemeName = "bold" | "luxe"
export const THEMES: { id: ThemeName; label: string; hint: string }[] = [
  { id: "bold", label: "Alpha", hint: "Gold & red · bold caps (logo colours)" },
  { id: "luxe", label: "Black & Gold", hint: "Champagne gold · serif luxury" },
]

const KEY = "forge-theme"
const ThemeCtx = createContext<{ theme: ThemeName; setTheme: (t: ThemeName) => void; toggle: () => void } | null>(null)

function readStored(): ThemeName {
  try {
    const v = localStorage.getItem(KEY)
    return v === "luxe" ? "luxe" : "bold"
  } catch {
    return "bold"
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(readStored)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.classList.add("dark")
    try { localStorage.setItem(KEY, theme) } catch { /* storage unavailable */ }
  }, [theme])

  const setTheme = useCallback((t: ThemeName) => setThemeState(t), [])
  const toggle = useCallback(() => setThemeState((t) => (t === "bold" ? "luxe" : "bold")), [])

  return <ThemeCtx.Provider value={{ theme, setTheme, toggle }}>{children}</ThemeCtx.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeCtx)
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider")
  return ctx
}
