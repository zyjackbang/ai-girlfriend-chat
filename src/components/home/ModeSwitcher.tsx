import { useEffect, useRef, useState } from "react"
import {
  Check,
  ChevronDown,
  MessageSquareText,
  Sparkles,
} from "lucide-react"
import {
  H3_MODES,
  type AppWorkspace,
  type H3Mode,
} from "@/pages/Home/useHome"
import { cn } from "@/lib/utils"

type ModeSwitcherProps = {
  workspace: AppWorkspace
  onWorkspaceChange: (ws: AppWorkspace) => void
  activeMode: H3Mode
  onModeChange: (mode: H3Mode) => void
  disabled?: boolean
}

export function ModeSwitcher({
  workspace,
  onWorkspaceChange,
  activeMode,
  onModeChange,
  disabled = false,
}: ModeSwitcherProps) {
  const [modeOpen, setModeOpen] = useState(false)
  const [h3ModeOpen, setH3ModeOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const activeMeta = H3_MODES.find((mode) => mode.id === activeMode) ?? H3_MODES[0]

  useEffect(() => {
    if (!modeOpen && !h3ModeOpen) return
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      setModeOpen(false)
      setH3ModeOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [modeOpen, h3ModeOpen])

  return (
    <div className="flex min-w-0 items-center gap-1.5" ref={rootRef}>
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={modeOpen}
          onClick={() => {
            setModeOpen((value) => !value)
            setH3ModeOpen(false)
          }}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm transition disabled:opacity-50",
            modeOpen
              ? "border-primary/40 bg-primary/10 text-primary"
              : "border-border/80 bg-secondary/70 text-foreground hover:border-primary/30",
          )}
        >
          {workspace === "chat" ? (
            <MessageSquareText className="h-3.5 w-3.5" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {workspace === "chat" ? "自由聊天" : "提示词反推"}
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition", modeOpen && "rotate-180")}
          />
        </button>
        {modeOpen ? (
          <div
            role="listbox"
            className="absolute left-0 top-full z-40 mt-1.5 w-56 overflow-hidden rounded-2xl border border-border bg-card py-1 shadow-md"
          >
            <button
              type="button"
              role="option"
              aria-selected={workspace === "chat"}
              onClick={() => {
                onWorkspaceChange("chat")
                setModeOpen(false)
              }}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2.5 text-left transition hover:bg-primary/8",
                workspace === "chat" && "bg-primary/10",
              )}
            >
              <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">自由聊天</span>
                <span className="block truncate text-xs text-muted-foreground">闲聊 / 推演 / 陪聊</span>
              </span>
              {workspace === "chat" ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
            </button>
            <button
              type="button"
              role="option"
              aria-selected={workspace === "h3"}
              onClick={() => {
                onWorkspaceChange("h3")
                setModeOpen(false)
              }}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2.5 text-left transition hover:bg-primary/8",
                workspace === "h3" && "bg-primary/10",
              )}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">提示词反推</span>
                <span className="block truncate text-xs text-muted-foreground">文字反推画面提示词</span>
              </span>
              {workspace === "h3" ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
            </button>
          </div>
        ) : null}
      </div>

      {workspace === "h3" ? (
        <div className="relative min-w-0">
          <button
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={h3ModeOpen}
            onClick={() => {
              setH3ModeOpen((value) => !value)
              setModeOpen(false)
            }}
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-left shadow-sm transition disabled:opacity-50",
              h3ModeOpen
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 bg-secondary/70 text-foreground hover:border-primary/30",
            )}
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium leading-tight">{activeMeta.labelZh}</span>
              <span className="block truncate font-mono text-[10px] leading-tight text-muted-foreground">{activeMeta.labelEn}</span>
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-primary transition", h3ModeOpen && "rotate-180")} />
          </button>

          {h3ModeOpen ? (
            <div role="listbox" className="absolute left-0 top-full z-40 mt-1.5 w-60 overflow-hidden rounded-2xl border border-border bg-card py-1 shadow-md">
              {H3_MODES.map((mode) => {
                const active = mode.id === activeMode
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    title={mode.hint}
                    onClick={() => {
                      onModeChange(mode.id)
                      setH3ModeOpen(false)
                    }}
                    className={cn("flex w-full flex-col px-3 py-2.5 text-left transition hover:bg-primary/8", active && "bg-primary/10")}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">{mode.labelZh}</span>
                      <span className="font-mono text-xs text-primary">{mode.labelEn}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">{mode.hint}</span>
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
