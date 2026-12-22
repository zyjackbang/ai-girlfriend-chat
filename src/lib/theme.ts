export type AppTheme = "light" | "dark"

export const THEME_STORAGE_KEY = "h3-app-theme-v1"

export function getSystemTheme(): AppTheme {
  if (typeof window === "undefined") return "light"
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light"
  } catch {
    return "light"
  }
}

export function readStoredTheme(): AppTheme | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    if (v === "light" || v === "dark") return v
  } catch {
    /* ignore */
  }
  return null
}

export function resolveInitialTheme(): AppTheme {
  return readStoredTheme() ?? "light"
}

export function applyTheme(theme: AppTheme) {
  if (typeof document === "undefined") return
  const root = document.documentElement
  root.classList.toggle("dark", theme === "dark")
  root.dataset.theme = theme
  root.style.colorScheme = theme
}

export function persistTheme(theme: AppTheme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    /* ignore */
  }
}

export function setTheme(theme: AppTheme) {
  applyTheme(theme)
  persistTheme(theme)
  try {
    window.dispatchEvent(
      new CustomEvent("app-theme-change", { detail: { theme } }),
    )
  } catch {
    /* ignore */
  }
}

export function toggleTheme(current?: AppTheme): AppTheme {
  const cur =
    current ??
    (document.documentElement.classList.contains("dark") ? "dark" : "light")
  const next: AppTheme = cur === "dark" ? "light" : "dark"
  setTheme(next)
  return next
}
