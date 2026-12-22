import { useEffect, useRef, useState } from "react"
import { Check, Heart, MessageSquarePlus, Trash2, X } from "lucide-react"
import type { SessionListItem } from "@/pages/Home/useHome"
import { cn } from "@/lib/utils"

type SessionDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  items: SessionListItem[]
  activeId: string | null
  disabled?: boolean
  onCreate: () => void
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onRename?: (id: string, title: string) => void
  createLabel?: string
}

function formatTime(ts: number): string {
  if (!ts) return ""
  const d = new Date(ts)
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes(),
    ).padStart(2, "0")}`
  }
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function SessionDrawer({
  open,
  onOpenChange,
  title,
  items,
  activeId,
  disabled = false,
  onCreate,
  onSelect,
  onDelete,
  onRename,
  createLabel = "新建对话",
}: SessionDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const inputRef = useRef<HTMLInputElement | null>(null)
  const editBoxRef = useRef<HTMLDivElement | null>(null)
  const editTitleRef = useRef("")
  const editingIdRef = useRef<string | null>(null)

  useEffect(() => {
    editTitleRef.current = editTitle
  }, [editTitle])

  useEffect(() => {
    editingIdRef.current = editingId
  }, [editingId])

  useEffect(() => {
    if (!open) {
      setEditingId(null)
      setEditTitle("")
    }
  }, [open])

  useEffect(() => {
    if (!editingId) return
    const t = window.setTimeout(() => {
      const el = inputRef.current
      if (!el) return
      el.focus()
      el.select()
    }, 30)
    return () => window.clearTimeout(t)
  }, [editingId])

  const commitRename = () => {
    const id = editingIdRef.current
    if (!id) return
    if (onRename) {
      const next = editTitleRef.current.trim().slice(0, 40)
      if (next) onRename(id, next)
    }
    setEditingId(null)
    setEditTitle("")
  }

  const cancelRename = () => {
    setEditingId(null)
    setEditTitle("")
  }

  // 点输入框以外任意处（含列表其它区域、遮罩、页面）即确认改名
  useEffect(() => {
    if (!editingId) return
    const onPointerDown = (e: PointerEvent) => {
      const box = editBoxRef.current
      const target = e.target as Node | null
      if (box && target && box.contains(target)) return
      commitRename()
    }
    // 延迟一帧，避免「点名称进入编辑」的同一次点击立刻提交
    const timer = window.setTimeout(() => {
      document.addEventListener("pointerdown", onPointerDown, true)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("pointerdown", onPointerDown, true)
    }
  }, [editingId, onRename])

  return (
    <>
      <div
        className={cn(
          "absolute inset-0 z-40 bg-foreground/20 transition-opacity",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
        onClick={() => {
          if (editingId) commitRename()
          onOpenChange(false)
        }}
        aria-hidden={!open}
      />

      <aside
        className={cn(
          "absolute inset-y-0 left-0 z-50 flex w-[min(18.5rem,86vw)] flex-col border-r border-border/80 bg-card shadow-md transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!open}
        aria-label="对话列表"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              <span className="title-ink-solid">{title}</span>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              点卡片打开 · 点名称改名
            </p>
          </div>
          <button
            type="button"
            aria-label="收起列表"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-secondary/70 text-muted-foreground transition hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-border/60 p-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onCreate()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-primary/30 bg-primary/10 px-3 py-2 text-sm font-medium text-primary shadow-sm transition hover:bg-primary/15 disabled:opacity-50"
          >
            <MessageSquarePlus className="h-4 w-4" />
            {createLabel}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {items.length === 0 ? (
            <p className="px-2 py-8 text-center text-xs text-muted-foreground">
              还没有对话，点上方新建一条
            </p>
          ) : (
            <ul className="space-y-1.5">
              {items.map((item) => {
                const active = item.id === activeId
                const editing = editingId === item.id
                return (
                  <li key={item.id}>
                    <div
                      role="button"
                      tabIndex={disabled || editing ? -1 : 0}
                      aria-current={active ? "true" : undefined}
                      aria-label={`打开对话 ${item.title || "未命名对话"}`}
                      className={cn(
                        "group flex w-full items-start gap-2 rounded-2xl border px-2 py-2 text-left shadow-sm transition",
                        active
                          ? "border-primary/40 bg-primary/10"
                          : "border-border/80 bg-secondary/40 hover:border-primary/30",
                        disabled || editing
                          ? "cursor-default"
                          : "cursor-pointer",
                      )}
                      onClick={() => {
                        if (disabled || editing) return
                        onSelect(item.id)
                      }}
                      onKeyDown={(e) => {
                        if (disabled || editing) return
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          onSelect(item.id)
                        }
                      }}
                    >
                      {/* 女友聊天：左侧放她的头像（无头像用爱心徽标），和普通对话一眼区分 */}
                      {item.templateId === "girlfriend" ? (
                        item.avatarUrl ? (
                          <img
                            src={item.avatarUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="mt-0.5 h-9 w-9 shrink-0 rounded-full border border-border/70 object-cover"
                          />
                        ) : (
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
                            <Heart className="h-4 w-4" />
                          </span>
                        )
                      ) : null}
                      {editing ? (
                        <div
                          ref={editBoxRef}
                          className="min-w-0 flex-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1">
                            <input
                              ref={inputRef}
                              value={editTitle}
                              disabled={disabled}
                              maxLength={40}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault()
                                  commitRename()
                                } else if (e.key === "Escape") {
                                  e.preventDefault()
                                  cancelRename()
                                }
                              }}
                              className="min-w-0 flex-1 rounded-lg border border-primary/40 bg-background px-2 py-1 text-sm text-foreground outline-none focus-visible:shadow-[var(--focus-ring)]"
                              placeholder="输入对话名称"
                            />
                            <button
                              type="button"
                              aria-label="确认改名"
                              disabled={disabled || !editTitle.trim()}
                              onClick={(e) => {
                                e.stopPropagation()
                                commitRename()
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            点别处或 Enter 保存 · Esc 取消
                          </p>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            {/* 仅名称文字进入重命名；其余区域打开对话 */}
                            <span
                              role={onRename && !disabled ? "button" : undefined}
                              tabIndex={onRename && !disabled ? 0 : undefined}
                              title={
                                onRename ? "点击修改名称" : item.title || ""
                              }
                              onClick={(e) => {
                                if (!onRename || disabled) return
                                e.preventDefault()
                                e.stopPropagation()
                                setEditingId(item.id)
                                setEditTitle(item.title || "")
                              }}
                              onKeyDown={(e) => {
                                if (!onRename || disabled) return
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  setEditingId(item.id)
                                  setEditTitle(item.title || "")
                                }
                              }}
                              className={cn(
                                "min-w-0 truncate text-sm font-medium",
                                active ? "text-primary" : "text-foreground",
                                onRename && !disabled
                                  ? "rounded-sm hover:underline"
                                  : "",
                              )}
                            >
                              {item.title || "未命名对话"}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {formatTime(item.updatedAt)}
                            </span>
                          </div>
                          <p
                            className={cn(
                              "mt-0.5 truncate text-xs",
                              item.templateId === "girlfriend"
                                ? "font-medium text-primary/80"
                                : "text-muted-foreground",
                            )}
                          >
                            {item.subtitle || "点击打开"}
                          </p>
                        </div>
                      )}
                      <button
                        type="button"
                        aria-label="删除对话"
                        disabled={disabled}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          onDelete(item.id)
                        }}
                        className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-70 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </aside>
    </>
  )
}
