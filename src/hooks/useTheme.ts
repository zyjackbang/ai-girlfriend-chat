import { useCallback, useEffect, useState } from "react"
import {
  applyTheme,
  resolveInitialTheme,
  setTheme as commitTheme,
  toggleTheme as flipTheme,
  type AppTheme,
} from "@/lib/theme"

export function useTheme() {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    if (typeof window === "undefined") return "light"
    const initial = resolveInitialTheme()
    applyTheme(initial)
    return initial
  })

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<{ theme?: AppTheme }>).detail
      if (detail?.theme === "light" || detail?.theme === "dark") {
        setThemeState(detail.theme)
      }
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key !== "h3-app-theme-v1") return
      if (e.newValue === "light" || e.newValue === "dark") {
        applyTheme(e.newValue)
        setThemeState(e.newValue)
      }
    }
    window.addEventListener("app-theme-change", onCustom as EventListener)
    window.addEventListener("storage", onStorage)
    return () => {
      window.removeEventListener("app-theme-change", onCustom as EventListener)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  const setTheme = useCallback((next: AppTheme) => {
    commitTheme(next)
    setThemeState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    const next = flipTheme(theme)
    setThemeState(next)
    return next
  }, [theme])

  return { theme, setTheme, toggleTheme, isDark: theme === "dark" }
}
