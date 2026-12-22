import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from "react"
import {
  Camera,
  ChevronDown,
  ClipboardPaste,
  Expand,
  History,
  ImagePlus,
  Loader2,
  Plus,
  SendHorizontal,
  X,
} from "lucide-react"
import type {
  AppWorkspace,
  AttachedRefImage,
  DURATION_CHIPS,
  LlmModelGroup,
  LlmModelId,
  LlmThinkingMode,
  PromptLanguage,
  SlashCommand,
} from "@/pages/Home/useHome"
import { cn, thumbUrl } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ComposerBarProps = {
  workspace: AppWorkspace
  draftText: string
  onDraftChange: (value: string) => void
  placeholder: string
  durationHint: string
  durationChips: typeof DURATION_CHIPS
  onDurationChange: (value: string) => void
  selectedModel: LlmModelId
  modelGroups: LlmModelGroup[]
  onModelChange: (model: LlmModelId) => void
  promptLanguage: PromptLanguage
  onPromptLanguageChange: (lang: PromptLanguage) => void
  onSend: () => void
  isGenerating: boolean
  isUploading: boolean
  errorMessage: string
  attachedImages: AttachedRefImage[]
  onRemoveImage: (id: string) => void
  onPickFiles: (files: FileList | File[]) => void
  onPasteClipboard: () => void
  onOpenHistory: () => void
  /** 引用的聊天图片（仅一张）：直接发送 = 对着它继续聊；
   *  带 /image /photo /video /edit 指令 = 作为参考图 */
  quotedImageUrl?: string | null
  onClearQuote?: () => void
  /** 敲「/」弹出的功能指令目录（空数组=不启用指令模式）；选中即落入输入框继续写参数 */
  slashCommands?: SlashCommand[]
  /** 实验性群聊的在场角色（主角 + 辅助）：敲「@」弹出快捷选择，点选插入 @名字；
   *  空数组 = 不在群聊里，不启用点名面板 */
  groupMembers?: { name: string; avatarUrl?: string }[]
}

export function ComposerBar({
  workspace,
  draftText,
  onDraftChange,
  placeholder,
  durationHint,
  durationChips,
  onDurationChange,
  selectedModel,
  modelGroups,
  onModelChange,
  promptLanguage,
  onPromptLanguageChange,
  onSend,
  isGenerating,
  isUploading,
  errorMessage,
  attachedImages,
  onRemoveImage,
  onPickFiles,
  onPasteClipboard,
  onOpenHistory,
  quotedImageUrl,
  onClearQuote,
  slashCommands = [],
  groupMembers = [],
}: ComposerBarProps) {
  const isChat = workspace === "chat"
  // 只挂了引用图（没打字、没附件）也允许发送 = 对着这张图继续聊
  const canSend =
    (draftText.trim().length > 0 ||
      attachedImages.length > 0 ||
      !!quotedImageUrl) &&
    !isUploading
  const [menuOpen, setMenuOpen] = useState(false)
  const [fullscreenOpen, setFullscreenOpen] = useState(false)
  const [dragOverComposer, setDragOverComposer] = useState(false)
  const [dragOverFullscreen, setDragOverFullscreen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const fullscreenTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const composerDragDepth = useRef(0)
  const fullscreenDragDepth = useRef(0)

  // ---- 斜杠指令模式：光标前那截「/xxx」还没敲空格时弹出备选 ----
  const [slashIndex, setSlashIndex] = useState(0)
  const [slashDismissed, setSlashDismissed] = useState(false)
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const slashListRef = useRef<HTMLDivElement | null>(null)
  /** 光标位置：指令前缀按「光标前那一截」判定，所以草稿里已经有内容、
   *  在开头或句中补敲「/」时面板同样要弹出来（旧版只认整条草稿以 / 开头） */
  const [caretPos, setCaretPos] = useState(0)
  /** 面板选中后要把光标落到指令后面（参数位），等草稿回写完成再设 */
  const pendingCaretRef = useRef<number | null>(null)
  const readCaret = (el: { selectionStart: number | null; value: string } | null) => {
    if (!el) return
    setCaretPos(
      typeof el.selectionStart === "number" ? el.selectionStart : el.value.length,
    )
  }
  // 不做 trim：Tab 补全出的「/image 」带尾空格 = 已进入参数位，面板保持收起
  // 中文输入法（尤其手机）敲出的是全角「／」：发送端指令解析认 [/／]，
  // 面板判定也要把全角斜杠归一成半角，否则打全角斜杠不弹选项
  const slashSpan = useMemo(() => {
    if (!draftText || slashCommands.length === 0) return null
    const caret = Math.max(0, Math.min(caretPos, draftText.length))
    const before = draftText.slice(0, caret)
    // 光标前最近的一截非空白文本，且必须以斜杠开头（半角或全角）
    const m = before.match(/(?:^|\s)([/／]\S*)$/)
    if (!m) return null
    const raw = m[1]
    const token = raw.replace(/／/g, "/").toLowerCase()
    if (!/^\/\S*$/.test(token)) return null
    return { start: caret - raw.length, end: caret, token }
  }, [draftText, caretPos, slashCommands.length])
  const slashToken = slashSpan?.token ?? null
  const slashMatches = useMemo(() => {
    if (!slashToken || slashCommands.length === 0) return []
    return slashCommands.filter((c) => c.trigger.startsWith(slashToken))
  }, [slashToken, slashCommands])
  const slashOpen = slashMatches.length > 0 && !slashDismissed
  useEffect(() => {
    // 换了指令前缀就重新亮面板、高亮回到第一条
    setSlashIndex(0)
    setSlashDismissed(false)
  }, [slashToken])
  useEffect(() => {
    // 高亮项跟着滑动/方向键跑，别滑出可视区
    if (!slashOpen) return
    const el = slashListRef.current?.querySelector<HTMLElement>(
      `[data-slash-idx="${slashIndex}"]`,
    )
    el?.scrollIntoView({ block: "nearest" })
  }, [slashIndex, slashOpen])
  useEffect(() => {
    // 草稿回写完成后把光标放到「指令 + 空格」之后，接着就能写画面要求
    const want = pendingCaretRef.current
    if (want == null) return
    pendingCaretRef.current = null
    const el = composerTextareaRef.current
    if (!el) return
    el.focus()
    const pos = Math.max(0, Math.min(want, el.value.length))
    el.setSelectionRange(pos, pos)
    setCaretPos(pos)
  }, [draftText])
  const slashPick = (i: number) =>
    slashMatches[Math.min(i, slashMatches.length - 1)]
  /** 手机上在面板上下滑动换高亮：滑过一行的高度就切一条，抬手后再点一下才执行 */
  const slashSwipeRef = useRef<{ y: number } | null>(null)
  const slashSwipedRef = useRef(false)
  // 手机上点弹出列表的坑：手指落下去输入框先失焦、软键盘收起，100dvh 布局
  // 一变弹窗整体移位，click 就落空。触摸阶段 preventDefault 锁住焦点与键盘，
  // 抬手时直接执行；preventDefault(touchend) 会吞掉后续合成 click，不会双触发。
  // 刚滑过一轮的抬手只当「定位」，不当确认——否则滑到一半松手就把指令发出去了
  const touchPick = (fn: () => void) => ({
    onTouchStart: (e: ReactTouchEvent) => e.preventDefault(),
    onTouchEnd: (e: ReactTouchEvent) => {
      e.preventDefault()
      if (slashSwipedRef.current) {
        slashSwipedRef.current = false
        return
      }
      fn()
    },
  })
  const slashSwipeHandlers = {
    onTouchStart: (e: ReactTouchEvent) => {
      const t = e.touches[0]
      slashSwipeRef.current = { y: t?.clientY ?? 0 }
    },
    onTouchMove: (e: ReactTouchEvent) => {
      const st = slashSwipeRef.current
      const t = e.touches[0]
      if (!st || !t || slashMatches.length < 2) return
      const dy = t.clientY - st.y
      // 一行约 56px：滑过半行就换一条，手感跟手又不至于乱跳
      if (Math.abs(dy) < 28) return
      st.y = t.clientY
      slashSwipedRef.current = true
      const dir = dy > 0 ? -1 : 1 // 手指往上滑 = 往下一条
      setSlashIndex((i) => (i + dir + slashMatches.length) % slashMatches.length)
      e.preventDefault()
    },
    onTouchEnd: () => {
      slashSwipeRef.current = null
    },
    onTouchCancel: () => {
      slashSwipeRef.current = null
    },
  }
  /** 选中即落入输入框：就地替换光标前那截前缀（保留草稿里已有的其它内容），
   *  指令后面留一个空格当参数位，写好了再发送（不直接执行） */
  const runSlashCommand = (trigger: string) => {
    setSlashDismissed(true)
    if (!slashSpan) {
      onDraftChange(`${trigger} `)
      return
    }
    pendingCaretRef.current = slashSpan.start + trigger.length + 1
    onDraftChange(
      draftText.slice(0, slashSpan.start) +
        trigger +
        " " +
        draftText.slice(slashSpan.end),
    )
  }
  /** Tab 只补全不执行：留出「/image 画面要求」的参数位 */
  const completeSlashCommand = (trigger: string) => {
    runSlashCommand(trigger)
  }

  // ---- 群聊 @点名：光标前敲「@」（全半角都认）弹出在场角色快捷选择 ----
  const [mentionDismissed, setMentionDismissed] = useState(false)
  const mentionSpan = useMemo(() => {
    if (!draftText || groupMembers.length === 0) return null
    const caret = Math.max(0, Math.min(caretPos, draftText.length))
    const before = draftText.slice(0, caret)
    // 光标前最近一截「@xxx」（前面是开头或空白才算点名，邮箱之类不误弹）
    const m = before.match(/(?:^|\s)([@＠][^\s@＠]*)$/)
    if (!m) return null
    return { start: caret - m[1].length, end: caret, query: m[1].slice(1) }
  }, [draftText, caretPos, groupMembers.length])
  const mentionQuery = mentionSpan?.query ?? null
  const mentionMatches = useMemo(() => {
    if (!mentionSpan) return []
    const q = mentionSpan.query.trim().toLowerCase()
    return groupMembers.filter(
      (mem) => !q || mem.name.toLowerCase().includes(q),
    )
  }, [mentionSpan, groupMembers])
  const mentionOpen = mentionMatches.length > 0 && !mentionDismissed
  useEffect(() => {
    // 换了点名前缀就重新亮面板
    setMentionDismissed(false)
  }, [mentionQuery])
  /** 选中角色：把光标前那截「@xx」换成「@名字 」（尾空格方便接着写正文） */
  const runMentionPick = (displayName: string) => {
    setMentionDismissed(true)
    if (!mentionSpan) return
    const insert = `@${displayName} `
    pendingCaretRef.current = mentionSpan.start + insert.length
    onDraftChange(
      draftText.slice(0, mentionSpan.start) +
        insert +
        draftText.slice(mentionSpan.end),
    )
  }

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (menuRef.current && !menuRef.current.contains(t)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [menuOpen])

  useEffect(() => {
    if (!fullscreenOpen) return
    const t = window.setTimeout(() => {
      const el = fullscreenTextareaRef.current
      if (!el) return
      el.focus()
      const len = el.value.length
      el.setSelectionRange(len, len)
    }, 40)
    return () => window.clearTimeout(t)
  }, [fullscreenOpen])

  const handlePasteFiles = (
    e: React.ClipboardEvent<HTMLTextAreaElement>,
  ) => {
    const items = e.clipboardData?.items
    if (!items) return
    const files: File[] = []
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i]
      // 部分浏览器/截图工具会把剪贴板图片的 MIME 留空，仍按文件交给上层做图片判定。
      if (it.kind === "file") {
        const f = it.getAsFile()
        if (f) files.push(f)
      }
    }
    if (files.length) {
      e.preventDefault()
      onPickFiles(files)
    }
  }

  const collectImageFiles = (dt: DataTransfer | null): File[] => {
    if (!dt) return []
    const out: File[] = []
    if (dt.files?.length) {
      for (let i = 0; i < dt.files.length; i += 1) {
        const f = dt.files[i]
        if (
          f &&
          (f.type.startsWith("image/") ||
            /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name || ""))
        ) {
          out.push(f)
        }
      }
    }
    if (!out.length && dt.items?.length) {
      for (let i = 0; i < dt.items.length; i += 1) {
        const it = dt.items[i]
        if (it.kind === "file" && it.type.startsWith("image/")) {
          const f = it.getAsFile()
          if (f) out.push(f)
        }
      }
    }
    return out
  }

  const canDropFiles = !isUploading

  const makeDragHandlers = (
    setOver: (v: boolean) => void,
    depthRef: React.MutableRefObject<number>,
  ) => ({
    onDragEnter: (e: React.DragEvent) => {
      if (!canDropFiles) return
      if (![...e.dataTransfer.types].includes("Files")) return
      e.preventDefault()
      e.stopPropagation()
      depthRef.current += 1
      setOver(true)
    },
    onDragOver: (e: React.DragEvent) => {
      if (!canDropFiles) return
      if (![...e.dataTransfer.types].includes("Files")) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = "copy"
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!canDropFiles) return
      e.preventDefault()
      e.stopPropagation()
      depthRef.current = Math.max(0, depthRef.current - 1)
      if (depthRef.current === 0) setOver(false)
    },
    onDrop: (e: React.DragEvent) => {
      if (!canDropFiles) return
      e.preventDefault()
      e.stopPropagation()
      depthRef.current = 0
      setOver(false)
      const files = collectImageFiles(e.dataTransfer)
      if (files.length) onPickFiles(files)
    },
  })

  const composerDrag = makeDragHandlers(setDragOverComposer, composerDragDepth)
  const fullscreenDrag = makeDragHandlers(
    setDragOverFullscreen,
    fullscreenDragDepth,
  )

  const langIsEn = promptLanguage === "en"
  const activeModelGroup =
    modelGroups.find((group) =>
      group.options.some((option) => option.id === selectedModel),
    ) ?? modelGroups[0]
  const activeThinkingMode: LlmThinkingMode = activeModelGroup?.id ?? "deep"

  const switchThinkingMode = (mode: LlmThinkingMode) => {
    const group = modelGroups.find((item) => item.id === mode)
    const nextModel = group?.options[0]?.id
    if (nextModel) onModelChange(nextModel)
  }

  return (
    <>
      <div className="shrink-0 border-t border-border/70 bg-card/95 backdrop-blur-md">
        <div className="mx-auto w-full max-w-3xl px-3 py-1.5 sm:px-4">
          {errorMessage ? (
            <p className="mb-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
              {errorMessage}
            </p>
          ) : null}

          <div className="relative mb-1 flex min-w-0 items-center gap-1.5">
            <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="shrink-0 text-xs text-muted-foreground">模型</span>
            <div
              className="flex shrink-0 items-center rounded-full border border-border bg-secondary/40 p-0.5"
              role="tablist"
              aria-label="思考模式"
            >
              {modelGroups.map((group) => {
                const active = activeThinkingMode === group.id
                return (
                  <button
                    key={group.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={group.hint}
                    onClick={() => switchThinkingMode(group.id)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-medium transition focus-visible:shadow-[var(--focus-ring)]",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {group.label}
                  </button>
                )
              })}
            </div>

            {activeModelGroup?.options.length ? (
              <div className="relative shrink-0">
                <select
                  aria-label={`${activeModelGroup.label}模型`}
                  title={`切换${activeModelGroup.label}模型`}
                  value={selectedModel}
                  onChange={(event) =>
                    onModelChange(event.target.value as LlmModelId)
                  }
                  className="h-7 appearance-none rounded-full border border-border bg-card py-0 pl-2.5 pr-7 text-xs text-foreground shadow-sm outline-none transition hover:border-primary/40 focus:border-primary focus-visible:shadow-[var(--focus-ring)]"
                >
                  {activeModelGroup.options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
              </div>
            ) : null}

            {!isChat ? (
              <>
                <span className="mx-0.5 h-3 w-px shrink-0 bg-border" aria-hidden />
                <span className="shrink-0 text-xs text-muted-foreground">时长</span>
                {/* 工具条所在行是横向滚动容器，自绘弹层会被裁切导致无法点击；
                    时长改用原生 select（与模型下拉同款），任何端都稳定可选。 */}
                <div className="relative shrink-0">
                  <select
                    aria-label="目标时长"
                    title="选择时长"
                    value={durationHint || "10s"}
                    onChange={(event) => onDurationChange(event.target.value)}
                    className="h-7 appearance-none rounded-full border border-border bg-card py-0 pl-2.5 pr-7 font-mono text-xs text-foreground shadow-sm outline-none transition hover:border-primary/40 focus:border-primary focus-visible:shadow-[var(--focus-ring)]"
                  >
                    {durationChips.map((chip) => (
                      <option key={chip} value={chip}>
                        {chip}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                </div>

                <span className="mx-0.5 h-3 w-px shrink-0 bg-border" aria-hidden />
                <span className="shrink-0 text-xs text-muted-foreground">语言</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={langIsEn}
                  aria-label="输出语言"
                  title={
                    langIsEn
                      ? "英文正文（对白保持原文）"
                      : "中文正文（字段名英文）"
                  }
                  onClick={() =>
                    onPromptLanguageChange(langIsEn ? "zh" : "en")
                  }
                  className={cn(
                    "relative inline-flex h-7 w-[4.25rem] shrink-0 items-center rounded-full border px-0.5 transition focus-visible:shadow-[var(--focus-ring)] disabled:opacity-50",
                    langIsEn
                      ? "border-primary/50 bg-primary/15"
                      : "border-primary/40 bg-primary/10",
                  )}
                >
                  <span className="pointer-events-none absolute left-1.5 text-xs font-medium text-muted-foreground/80">
                    中
                  </span>
                  <span className="pointer-events-none absolute right-1.5 text-xs font-medium text-muted-foreground/80">
                    EN
                  </span>
                  <span
                    className={cn(
                      "pointer-events-none z-10 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition-transform",
                      langIsEn ? "translate-x-[1.85rem]" : "translate-x-0",
                    )}
                  >
                    {langIsEn ? "EN" : "中"}
                  </span>
                </button>
              </>
            ) : null}
            </div>
          </div>

          {/* 引用的聊天图片：直接发送=对着它继续聊；带 /image /photo /video /edit=作参考图 */}
          {quotedImageUrl ? (
            <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/5 px-2 py-1.5 shadow-sm">
              <img
                src={thumbUrl(quotedImageUrl, 120)}
                alt="引用的图片"
                loading="lazy"
                decoding="async"
                className="h-9 w-9 shrink-0 rounded-md border border-border/60 object-cover"
              />
              <p className="min-w-0 flex-1 text-[11px] leading-snug text-muted-foreground">
                已引用图片：直接发送就对着它继续聊；带上 /image /photo /video /edit
                指令它就作参考图
              </p>
              <button
                type="button"
                aria-label="取消引用"
                onClick={() => onClearQuote?.()}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-sm hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {attachedImages.length > 0 ? (
            <div className="mb-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
              {attachedImages.map((img) => (
                <div
                  key={img.id}
                  className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-border bg-card shadow-sm"
                >
                  <img
                    src={thumbUrl(img.url, 200)}
                    alt={img.fileName || "参考图"}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="移除参考图"
                    onClick={() => onRemoveImage(img.id)}
                    disabled={isUploading}
                    className="absolute right-0.5 top-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-sm hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {isUploading ? (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-dashed border-primary/40 bg-primary/5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                </div>
              ) : null}
            </div>
          ) : null}

          <div
            className={cn(
              "relative flex items-end gap-1.5 rounded-[1.35rem] border bg-secondary/40 p-1.5 shadow-sm transition",
              dragOverComposer
                ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                : "border-border/80",
            )}
            {...composerDrag}
          >
            {dragOverComposer ? (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-primary/15 backdrop-blur-[1px]">
                <span className="rounded-full border border-primary/40 bg-background/90 px-3 py-1 text-xs font-medium text-primary shadow-sm">
                  松开以上传参考图
                </span>
              </div>
            ) : null}

            {/* 斜杠指令备选面板：敲「/」自动弹出（光标前是 /xxx 就弹，草稿里有内容也算），
                桌面点一下即落入输入框，手机上下滑动选、抬手再点一下确认 */}
            {slashOpen ? (
              <div
                ref={slashListRef}
                {...slashSwipeHandlers}
                style={{ touchAction: "none" }}
                className="absolute bottom-full left-1.5 right-1.5 z-40 mb-2 max-h-[55vh] overflow-y-auto overscroll-contain rounded-xl border border-border bg-card py-1 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-150"
              >
                {slashMatches.map((c, i) => (
                  <button
                    key={c.trigger}
                    type="button"
                    data-slash-idx={i}
                    // 不让点击抢走输入框焦点
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => runSlashCommand(c.trigger)}
                    {...touchPick(() => runSlashCommand(c.trigger))}
                    onMouseEnter={() => setSlashIndex(i)}
                    className={cn(
                      "flex w-full items-center gap-2.5 px-3 py-2 text-left transition",
                      i === slashIndex ? "bg-primary/10" : "hover:bg-secondary",
                    )}
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Camera className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <code className="font-mono text-xs font-semibold text-primary">
                          {c.trigger}
                        </code>
                        <span className="text-xs font-medium text-card-foreground">
                          {c.label}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {c.hint}
                      </span>
                    </span>
                    {i === slashIndex ? (
                      <>
                        <span className="hidden shrink-0 rounded border border-border/70 px-1 py-0.5 font-mono text-xs text-muted-foreground sm:inline">
                          Enter 执行
                        </span>
                        <span className="shrink-0 rounded border border-border/70 px-1 py-0.5 text-xs text-muted-foreground sm:hidden">
                          点一下选
                        </span>
                      </>
                    ) : null}
                  </button>
                ))}
                <p className="border-t border-border/60 px-3 pt-1.5 text-xs text-muted-foreground/80">
                  <span className="hidden sm:inline">
                    ↑↓ 选择 · Enter 立即执行 · Tab 补全后可加画面要求
                  </span>
                  <span className="sm:hidden">
                    上下滑动选一条 · 点一下放进输入框 · 后面还能接着写画面要求
                  </span>
                </p>
              </div>
            ) : null}

            {/* 群聊 @点名面板：在场角色（主角 + 辅助）快捷选择，点一下插入 @名字 */}
            {mentionOpen ? (
              <div className="absolute bottom-full left-1.5 right-1.5 z-40 mb-2 rounded-xl border border-border bg-card px-2.5 py-2 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-150">
                <p className="mb-1.5 px-0.5 text-xs text-muted-foreground">
                  点名字点名 TA——被点到的角色这轮必回
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {mentionMatches.map((mem) => (
                    <button
                      key={mem.name}
                      type="button"
                      // 不让点击抢走输入框焦点（手机键盘不收起）
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => runMentionPick(mem.name)}
                      {...touchPick(() => runMentionPick(mem.name))}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 py-1 pl-1 pr-3 text-xs font-medium text-foreground transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
                    >
                      {mem.avatarUrl ? (
                        <img
                          src={thumbUrl(mem.avatarUrl, 60)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-6 w-6 rounded-full border border-border/60 object-cover"
                        />
                      ) : (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                          {mem.name.slice(0, 1)}
                        </span>
                      )}
                      @{mem.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="relative shrink-0" ref={menuRef}>
              <button
                type="button"
                aria-label="添加参考图"
                disabled={isUploading}
                onClick={() => setMenuOpen((v) => !v)}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-border/80 bg-card text-primary shadow-sm transition hover:border-primary/50 hover:bg-primary/10 focus-visible:shadow-[var(--focus-ring)] disabled:opacity-40",
                  menuOpen && "border-primary bg-primary/15",
                )}
              >
                {isUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
              </button>

              {menuOpen ? (
                <div className="absolute bottom-full left-0 z-40 mb-2 w-44 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg">
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-foreground hover:bg-primary/10"
                    onClick={() => {
                      setMenuOpen(false)
                      fileInputRef.current?.click()
                    }}
                    {...touchPick(() => {
                      setMenuOpen(false)
                      fileInputRef.current?.click()
                    })}
                  >
                    <ImagePlus className="h-4 w-4 text-primary" />
                    选择图片
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-foreground hover:bg-primary/10"
                    onClick={() => {
                      setMenuOpen(false)
                      onPasteClipboard()
                    }}
                    {...touchPick(() => {
                      setMenuOpen(false)
                      onPasteClipboard()
                    })}
                  >
                    <ClipboardPaste className="h-4 w-4 text-primary" />
                    剪贴板
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-foreground hover:bg-primary/10"
                    onClick={() => {
                      setMenuOpen(false)
                      onOpenHistory()
                    }}
                    {...touchPick(() => {
                      setMenuOpen(false)
                      onOpenHistory()
                    })}
                  >
                    <History className="h-4 w-4 text-primary" />
                    历史记录
                  </button>
                </div>
              ) : null}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onPickFiles(e.target.files)
                  e.target.value = ""
                }}
              />
            </div>

            <textarea
              ref={composerTextareaRef}
              value={draftText}
              onChange={(e) => {
                // 光标位置要跟着每次输入更新：指令面板按「光标前那截」判定，
                // 草稿里已经有内容时在开头补敲「/」也要能弹出来
                readCaret(e.target)
                onDraftChange(e.target.value)
              }}
              onSelect={(e) => readCaret(e.currentTarget)}
              onKeyUp={(e) => readCaret(e.currentTarget)}
              onClick={(e) => readCaret(e.currentTarget)}
              onFocus={(e) => readCaret(e.currentTarget)}
              placeholder={placeholder}
              rows={1}
              onPaste={handlePasteFiles}
              onKeyDown={(e) => {
                // 指令面板打开时，方向键/Enter/Tab/Esc 先服务面板
                if (slashOpen) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault()
                    setSlashIndex((i) => (i + 1) % slashMatches.length)
                    return
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault()
                    setSlashIndex(
                      (i) => (i - 1 + slashMatches.length) % slashMatches.length,
                    )
                    return
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    runSlashCommand(slashPick(slashIndex).trigger)
                    return
                  }
                  if (e.key === "Tab") {
                    e.preventDefault()
                    completeSlashCommand(slashPick(slashIndex).trigger)
                    return
                  }
                  if (e.key === "Escape") {
                    e.preventDefault()
                    setSlashDismissed(true)
                    return
                  }
                }
                if (mentionOpen && e.key === "Escape") {
                  e.preventDefault()
                  setMentionDismissed(true)
                  return
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  if (canSend) onSend()
                }
              }}
              className="max-h-28 min-h-[2.25rem] flex-1 resize-none bg-transparent px-1.5 py-1.5 font-sans text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/45 disabled:opacity-60"
            />

            <button
              type="button"
              aria-label="全屏输入"
              title="全屏输入"
              onClick={() => setFullscreenOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-border/80 bg-card text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary focus-visible:shadow-[var(--focus-ring)] disabled:opacity-40"
            >
              <Expand className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              aria-label="发送"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md transition hover:opacity-95 focus-visible:shadow-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <SendHorizontal className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      <Dialog open={fullscreenOpen} onOpenChange={setFullscreenOpen}>
        <DialogContent
          className={cn(
            "app-vh flex w-screen max-w-none translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden rounded-none border-border bg-background p-0 text-foreground shadow-2xl sm:rounded-none",
            "left-[50%]",
          )}
          // 键盘弹出时层高等于可视区高，再整体上移键盘占高的一半，保持视觉居中
          style={{ top: "calc(50% - var(--kb-inset, 0px) / 2)" }}
        >
          <DialogHeader className="shrink-0 border-b border-border/80 px-4 py-3 text-left sm:px-6">
            <DialogTitle className="font-display text-lg title-ink-solid !inline-flex">
              全屏输入
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              方便编辑长描述；发送或关闭后回到底部输入区。
            </DialogDescription>
          </DialogHeader>

          <div
            className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 py-4 sm:px-6"
            {...fullscreenDrag}
          >
            {dragOverFullscreen ? (
              <div className="pointer-events-none absolute inset-4 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-primary/15 backdrop-blur-[1px]">
                <span className="rounded-full border border-primary/40 bg-background/95 px-4 py-2 text-sm font-medium text-primary shadow-sm">
                  松开以上传参考图
                </span>
              </div>
            ) : null}
            {quotedImageUrl ? (
              <div className="flex shrink-0 items-center gap-2 rounded-lg border border-primary/35 bg-primary/5 px-2 py-1.5">
                <img
                  src={thumbUrl(quotedImageUrl, 160)}
                  alt="引用的图片"
                  className="h-10 w-10 shrink-0 rounded-md border border-border/60 object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  已引用图片（带 /image /photo /video /edit 指令时作参考图）
                </span>
                <button
                  type="button"
                  aria-label="取消引用"
                  onClick={() => onClearQuote?.()}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-sm hover:text-destructive"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
            {attachedImages.length > 0 ? (
              <div className="flex shrink-0 gap-2 overflow-x-auto pb-1">
                {attachedImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-card"
                  >
                    <img
                      src={img.url}
                      alt={img.fileName || "参考图"}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            ) : null}
            <textarea
              ref={fullscreenTextareaRef}
              value={draftText}
              onChange={(e) => {
                readCaret(e.target)
                onDraftChange(e.target.value)
              }}
              onSelect={(e) => readCaret(e.currentTarget)}
              onKeyUp={(e) => readCaret(e.currentTarget)}
              onClick={(e) => readCaret(e.currentTarget)}
              placeholder={placeholder}
              onPaste={handlePasteFiles}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault()
                  if (canSend) {
                    onSend()
                    setFullscreenOpen(false)
                  }
                }
              }}
              className={cn(
                "min-h-0 w-full flex-1 resize-none rounded-2xl border bg-card px-4 py-3 font-sans text-base leading-relaxed text-foreground shadow-md outline-none placeholder:text-muted-foreground focus-visible:shadow-[var(--focus-ring)] disabled:opacity-60",
                dragOverFullscreen ? "border-primary" : "border-border/80",
              )}
            />
          </div>

          <div className="shrink-0 border-t border-border/80 bg-background/95 px-4 py-3 backdrop-blur-md sm:px-6">
            <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
              <p className="hidden text-xs text-muted-foreground sm:block">
                Ctrl/⌘ + Enter 发送
              </p>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(false)}
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-card px-4 text-sm text-foreground shadow-sm transition hover:border-primary/40"
                >
                  收起
                </button>
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={() => {
                    if (!canSend) return
                    onSend()
                    setFullscreenOpen(false)
                  }}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-md transition hover:opacity-95 disabled:opacity-40"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <SendHorizontal className="h-4 w-4" />
                  )}
                  发送
                </button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
