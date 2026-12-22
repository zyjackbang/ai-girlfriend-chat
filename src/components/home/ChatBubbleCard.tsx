import { memo, useEffect, useMemo, useRef, useState } from "react"
import {
  Bug,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  ImagePlus,
  Loader2,
  Maximize2,
  Minus,
  Pencil,
  RefreshCw,
  SendHorizontal,
  Sparkles,
  GitBranch,
  Info,
  PenLine,
  Quote,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
} from "lucide-react"
import { suggestReplyToText, type ChatBubble } from "@/pages/Home/useHome"
import { cn, isVideoUrl, thumbUrl } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ChatBubbleCardProps = {
  message: ChatBubble
  copiedId: string | null
  onCopy: (id: string, content: string) => void
  isGenerating?: boolean
  /** 生成阶段文案（pending 气泡展示；空 = 静默只转动画，如「对方正在输入…」） */
  genPhase?: string
  isUploading?: boolean
  onEditSend?: (turnId: string, text: string, imageUrls?: string[]) => void
  onSwitchBranch?: (turnId: string, branchIndex: number) => void
  /** 聊天：继续推演 */
  onContinuePlot?: (messageId: string, choice: string) => void
  /** 聊天：选项送 H3 */
  onSendChoiceToH3?: (messageId: string, choice: string) => void
  /** 聊天：整段助手内容送 H3 */
  onSendAssistantToH3?: (messageId: string) => void
  /** 聊天：编辑用户消息重发 */
  onEditChatSend?: (
    messageId: string,
    text: string,
    imageUrls?: string[],
  ) => void
  /** 聊天：编辑助手后作为修订重发 */
  onEditAssistantSend?: (messageId: string, text: string) => void
  /** 聊天：重新生成助手 */
  onRegenerateChat?: (messageId: string) => void
  /** 编辑弹层内上传参考图，返回 URL 列表 */
  onUploadEditImages?: (files: FileList | File[]) => Promise<string[]>
  /** 朗读本条助手消息（emotion 为 LLM 判定的中文心情词；speaker = 群聊辅助角色名，朗读音色跟着说话人走） */
  onSpeak?: (
    messageId: string,
    text: string,
    emotion?: string,
    speaker?: string,
  ) => void
  /** 连发组合并好的朗读文本（只有组尾气泡会带；渲染为气泡右下角小图标） */
  groupSpeak?: { text: string; emotion?: string } | null
  onStopSpeak?: () => void
  /** 当前正在朗读的消息 id */
  speakingId?: string | null
  /** 语音生成中 */
  ttsBusy?: boolean
  /** 连发合并：上一条是同角色同模板消息，隐藏头像占位与名字行、收紧间距 */
  compact?: boolean
  /** 点击自己气泡上的名字 → 打开「我的身份」编辑（user 气泡才有意义） */
  onEditIdentity?: () => void
  /** 左键/长按她的头像 → 查看她对你的状态面板（好感/依赖/堕落/服饰/敏感点） */
  onShowStatus?: () => void
  /** 右击她的头像 → 查看她的记忆构成（长期记忆/当前情景/短期记忆） */
  onShowMemory?: () => void
  /** 点选她替你想好的候选回复 → 直接发送 */
  onPickSuggestion?: (text: string) => void
  /** 组尾气泡上点击「帮我想怎么回」→ 以这条气泡为锚点生成候选 */
  onRequestSuggestReplies?: (messageId: string) => void
  /** 回复建议生成中 */
  suggestRepliesBusy?: boolean
  /** 点击失败预留位的重试 → 按原始要求就地重新生成（消息 id 由外层定位预留位） */
  onRetryImage?: (messageId: string) => void
  /** 聊天图片上的「引用」→ 挂起这张图，随下一条消息发出（仅可引用一张） */
  onQuoteImage?: (url: string) => void
}

/** 解析 Markdown 管道表；失败返回 null */
function parseMarkdownTable(
  text: string,
): { headers: string[]; rows: string[][] } | null {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return null
  const isPipeRow = (line: string) =>
    line.includes("|") && !/^[-*|:\s]+$/.test(line.replace(/\|/g, ""))
  const isSep = (line: string) =>
    /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line) ||
    /^[\s|:-]+$/.test(line)
  const splitCells = (line: string) => {
    let s = line.trim()
    if (s.startsWith("|")) s = s.slice(1)
    if (s.endsWith("|")) s = s.slice(0, -1)
    return s.split("|").map((c) => c.trim())
  }
  // 允许前后有少量非表格说明，优先找连续表块
  let start = -1
  for (let i = 0; i < lines.length - 1; i++) {
    if (isPipeRow(lines[i]) && isSep(lines[i + 1])) {
      start = i
      break
    }
  }
  if (start < 0) return null
  const headers = splitCells(lines[start])
  if (headers.length < 2) return null
  const rows: string[][] = []
  for (let i = start + 2; i < lines.length; i++) {
    const line = lines[i]
    if (!line.includes("|")) break
    if (isSep(line)) continue
    const cells = splitCells(line)
    if (cells.every((c) => !c)) continue
    // 列数对齐
    while (cells.length < headers.length) cells.push("")
    rows.push(cells.slice(0, headers.length))
  }
  if (rows.length === 0) return null
  return { headers, rows }
}

const MessageBody = memo(function MessageBody({
  content,
  isUser,
}: {
  content: string
  isUser: boolean
}) {
  // 解析结果缓存：旧版每次父组件重渲染都对全文重跑多轮正则扫描
  const table = useMemo(
    () => (!isUser ? parseMarkdownTable(content) : null),
    [content, isUser],
  )
  if (table) {
    return (
      <div className="max-w-full overflow-x-auto rounded-xl border border-border/70 bg-card/60 shadow-sm">
        <table className="w-max min-w-full max-w-none border-collapse text-left text-xs leading-relaxed sm:text-[13px]">
          <thead>
            <tr className="border-b border-border/80 bg-primary/10">
              {table.headers.map((h, i) => (
                <th
                  key={`h-${i}`}
                  className="whitespace-nowrap px-2.5 py-2 font-semibold text-primary"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr
                key={`r-${ri}`}
                className="border-b border-border/50 odd:bg-background/40 even:bg-secondary/30"
              >
                {row.map((cell, ci) => (
                  <td
                    key={`c-${ri}-${ci}`}
                    className="max-w-[14rem] px-2.5 py-2 align-top text-foreground"
                  >
                    <span className="whitespace-pre-wrap break-words">{cell}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <pre
      className={cn(
        "max-w-full whitespace-pre-wrap break-words font-sans text-[13px] leading-snug [overflow-wrap:anywhere] sm:text-sm sm:leading-relaxed",
        isUser ? "text-[hsl(var(--bubble-user-fg))]" : "",
      )}
    >
      {content}
    </pre>
  )
})

/** 简洁图标操作按钮：悬停/长按显示说明 */
function IconAction({
  title,
  onClick,
  disabled,
  tone = "ghost",
  active = false,
  children,
}: {
  title: string
  onClick: () => void
  disabled?: boolean
  tone?: "ghost" | "primary"
  active?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition focus-visible:shadow-[var(--focus-ring)] disabled:opacity-40",
        active
          ? "border-primary bg-primary/15 text-primary"
          : tone === "primary"
              ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
              : "border-border bg-background/60 text-muted-foreground hover:border-primary hover:text-primary",
      )}
    >
      {children}
    </button>
  )
}

export const ChatBubbleCard = memo(function ChatBubbleCard({
  message,
  copiedId,
  onCopy,
  isGenerating = false,
  genPhase = "",
  isUploading = false,
  onEditSend,
  onSwitchBranch,
  onContinuePlot,
  onSendChoiceToH3,
  onSendAssistantToH3,
  onEditChatSend,
  onEditAssistantSend,
  onRegenerateChat,
  onUploadEditImages,
  onSpeak,
  groupSpeak,
  onStopSpeak,
  speakingId,
  ttsBusy,
  compact = false,
  onEditIdentity,
  onShowStatus,
  onShowMemory,
  onPickSuggestion,
  onRequestSuggestReplies,
  suggestRepliesBusy = false,
  onRetryImage,
  onQuoteImage,
}: ChatBubbleCardProps) {
  // 头像专属按压：手机长按 480ms 呼出状态面板（不冒泡到行级长按，避免和操作条抢）
  const statusPressRef = useRef<number | null>(null)
  const statusPressStartRef = useRef<{ x: number; y: number } | null>(null)
  /** 头像长按定时器已触发：吞掉紧随的合成 contextmenu（会切到记忆页）
   *  和合成 click（会重复开状态面板），消除面板闪烁跳页 */
  const statusLongPressFiredRef = useRef(false)
  const clearStatusPress = () => {
    if (statusPressRef.current) {
      window.clearTimeout(statusPressRef.current)
      statusPressRef.current = null
    }
    statusPressStartRef.current = null
  }
  const isUser = message.role === "user"
  /** 实验性群聊：辅助角色发的消息（带 speaker）——名牌、头像、气泡底色都与主角区分 */
  const isAux = !isUser && !!message.speaker
  const isChat = message.workspace === "chat"
  const isPending = !!message.pending
  const isFailed = !!message.failed
  /** pending 气泡文案：用户侧 = /photo 正在出他拍她的照片，固定提示发送中；
   *  其余跟随全局生成阶段——为空则不显示文字（思考期只转动画），
   *  临近回复时上游会置「对方正在输入…」 */
  const pendingHint =
    message.workspace === "chat" && isUser ? "正在发送照片…" : genPhase
  const copied = copiedId === message.id
  const [editing, setEditing] = useState(false)
  const [readingOpen, setReadingOpen] = useState(false)
  // 临时调试：回复思考过程折叠面板的展开态
  const [debugOpen, setDebugOpen] = useState(false)
  // 照片全屏灯盒：点气泡里/全屏查看里的小图都会打开（黑底大图，点 X 或外面关）
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  // 灯盒下滑关闭手势：touchstart 记起点，touchend 下滑超阈值即关（手机端最顺手的返回方式）
  const lightboxTouchRef = useRef<{ y: number } | null>(null)
  // 图片引用按压：右键（PC）/ 长按 480ms（手机）图片本身 = 在按压处弹出小菜单
  //（引用为参考图 / 点开看大图），不再直接引用、也不弹行级操作条；
  // 长按触发后要吞掉紧随的合成 contextmenu 与抬手 click（防重复弹/误开灯盒）
  const [photoMenu, setPhotoMenu] = useState<{
    url: string
    x: number
    y: number
  } | null>(null)
  const quotePressRef = useRef<number | null>(null)
  const quotePressStartRef = useRef<{ x: number; y: number } | null>(null)
  const quotePressFiredRef = useRef(false)
  const suppressQuoteClickRef = useRef(false)
  const clearQuotePress = () => {
    if (quotePressRef.current) {
      window.clearTimeout(quotePressRef.current)
      quotePressRef.current = null
    }
    quotePressStartRef.current = null
  }
  const [editText, setEditText] = useState(message.content)
  const [editImageUrls, setEditImageUrls] = useState<string[]>(
    () => message.imageUrls ?? [],
  )
  const [choicePicker, setChoicePicker] = useState<string | null>(null)
  const [choiceCustomMode, setChoiceCustomMode] = useState(false)
  const [customChoiceText, setCustomChoiceText] = useState("")
  const [dragOverEdit, setDragOverEdit] = useState(false)
  const [editUploading, setEditUploading] = useState(false)
  // 操作条呼出：触屏长按 / PC 右键（contextmenu），不再用鼠标划过
  const [actionsOpen, setActionsOpen] = useState(false)
  // 候选回复默认折叠：成排胶囊会把对话流撑得忽长忽短，
  // 需要时点开一条小胶囊即可，不影响正常阅读
  const [suggestOpen, setSuggestOpen] = useState(false)
  const rowRef = useRef<HTMLDivElement | null>(null)
  const pressTimerRef = useRef<number | null>(null)
  const pressStartRef = useRef<{ x: number; y: number } | null>(null)
  /** 手机长按定时器已触发：紧随的合成 contextmenu 只拦截、不重复开面板/重置定时器 */
  const longPressFiredRef = useRef(false)
  /** 长按抬手后的合成 click 也要吞掉一次（定时器标记在 click 派发后才清） */
  const suppressNextClickRef = useRef(false)
  const clearPressTimer = () => {
    if (pressTimerRef.current != null) {
      window.clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
  }
  useEffect(() => clearPressTimer, [])
  // 呼出后：点气泡外的任何地方收起（气泡内点按钮不算）
  useEffect(() => {
    if (!actionsOpen) return
    const onDocDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        clearPressTimer()
        setActionsOpen(false)
      }
    }
    window.addEventListener("pointerdown", onDocDown)
    return () => window.removeEventListener("pointerdown", onDocDown)
  }, [actionsOpen])
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const editFileInputRef = useRef<HTMLInputElement | null>(null)
  const editDragDepth = useRef(0)

  const canAttachInEdit =
    !!onUploadEditImages && (isUser || !isChat) 

  useEffect(() => {
    if (!editing) {
      setEditText(message.content)
      setEditImageUrls(message.imageUrls ?? [])
      setDragOverEdit(false)
      editDragDepth.current = 0
    }
  }, [message.content, message.imageUrls, editing])

  useEffect(() => {
    if (!editing) return
    const t = window.setTimeout(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      const len = el.value.length
      el.setSelectionRange(len, len)
    }, 40)
    return () => window.clearTimeout(t)
  }, [editing])

  const branchLabel =
    typeof message.branchIndex === "number" &&
    typeof message.branchTotal === "number" &&
    message.branchTotal > 0
      ? `${message.branchIndex + 1}/${message.branchTotal}`
      : null

  const canPrev =
    !!message.canSwitchBranch &&
    typeof message.branchIndex === "number" &&
    message.branchIndex > 0
  const canNext =
    !!message.canSwitchBranch &&
    typeof message.branchIndex === "number" &&
    typeof message.branchTotal === "number" &&
    message.branchIndex < message.branchTotal - 1

  const closeEdit = () => {
    setEditing(false)
    setEditText(message.content)
    setEditImageUrls(message.imageUrls ?? [])
    setDragOverEdit(false)
    editDragDepth.current = 0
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

  const appendEditImages = async (files: FileList | File[]) => {
    if (!canAttachInEdit || !onUploadEditImages || editUploading) return
    const room = Math.max(0, 4 - editImageUrls.length)
    if (!room) return
    const list = Array.from(files || []).slice(0, room)
    if (!list.length) return
    setEditUploading(true)
    try {
      const urls = await onUploadEditImages(list)
      if (!urls.length) return
      setEditImageUrls((prev) => {
        const next = [...prev]
        for (const u of urls) {
          if (u && !next.includes(u) && next.length < 4) next.push(u)
        }
        return next
      })
    } finally {
      setEditUploading(false)
    }
  }

  const handleEditPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!canAttachInEdit) return
    const items = e.clipboardData?.items
    if (!items) return
    const files: File[] = []
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i]
      if (it.kind === "file" && it.type.startsWith("image/")) {
        const f = it.getAsFile()
        if (f) files.push(f)
      }
    }
    if (files.length) {
      e.preventDefault()
      void appendEditImages(files)
    }
  }

  const editDrag = {
    onDragEnter: (e: React.DragEvent) => {
      if (!canAttachInEdit || isUploading || editUploading) return
      if (![...e.dataTransfer.types].includes("Files")) return
      e.preventDefault()
      e.stopPropagation()
      editDragDepth.current += 1
      setDragOverEdit(true)
    },
    onDragOver: (e: React.DragEvent) => {
      if (!canAttachInEdit || isUploading || editUploading) return
      if (![...e.dataTransfer.types].includes("Files")) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = "copy"
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!canAttachInEdit) return
      e.preventDefault()
      e.stopPropagation()
      editDragDepth.current = Math.max(0, editDragDepth.current - 1)
      if (editDragDepth.current === 0) setDragOverEdit(false)
    },
    onDrop: (e: React.DragEvent) => {
      if (!canAttachInEdit || isUploading || editUploading) return
      e.preventDefault()
      e.stopPropagation()
      editDragDepth.current = 0
      setDragOverEdit(false)
      const files = collectImageFiles(e.dataTransfer)
      if (files.length) void appendEditImages(files)
    },
  }

  const submitEdit = () => {
    const next = editText.trim()
    if (!next && !editImageUrls.length) return
    if (isChat) {
      if (isUser) {
        if (!onEditChatSend) return
        onEditChatSend(message.id, next, editImageUrls)
      } else {
        if (!onEditAssistantSend) return
        onEditAssistantSend(message.id, next)
      }
      setEditing(false)
      return
    }
    if (!message.turnId || !onEditSend) return
    onEditSend(message.turnId, next, editImageUrls)
    setEditing(false)
  }

  // 照片一律独立图片消息（IM 照片那种），不装进对话气泡——她发的和他发的同一套逻辑；
  // 照片消息没有正文时连气泡都不渲染，只剩一张干净的图。
  // 用户只传图不打字时正文是「（已附 N 张参考图）」占位文本，照片独立后不再渲染占位气泡
  const standalonePhotos =
    !isPending && (message.imageUrls?.length ?? 0) > 0
      ? (message.imageUrls as string[])
      : null
  const placeholderOnly =
    !!standalonePhotos &&
    isUser &&
    /^（已附\s*\d+\s*张参考图）$/.test(message.content.trim())
  const isImageSlot =
    !!message.imagePending || (!!message.failed && !!message.imageJobId)
  const showBubble = !(
    (standalonePhotos &&
      (!message.content.trim() || placeholderOnly)) ||
    isImageSlot
  )

  // 系统提示面板（与她的人设无关）：中性样式整行居中，不进操作条/朗读/编辑等任何交互。
  // 早退在主 return 之前、所有 hooks 之后，不违反 hooks 规则
  if (message.notice) {
    return (
      <div className="flex w-full min-w-0 justify-center py-0.5">
        <div className="flex max-w-[92%] items-start gap-1.5 rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 text-muted-foreground shadow-sm">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
            {message.content}
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        ref={rowRef}
        className={cn(
          "group relative flex w-full min-w-0 max-w-full select-none [-webkit-touch-callout:none]",
          isUser ? "justify-end" : "justify-start",
        )}
        onContextMenu={(e) => {
          // 编辑框内放行系统菜单（粘贴要用）
          if ((e.target as HTMLElement).closest("input,textarea")) return
          // PC 右键呼出；手机长按尾随的这个事件也在这里被拦下，
          // 否则系统长按菜单/文字选择会把操作条打断（呼出 bug 的根源）
          e.preventDefault()
          clearPressTimer()
          // 手机长按：touch 定时器已开过面板，这里只拦截系统菜单，
          // 不重复 setState、不覆盖自动收起定时器（旧版双写导致闪烁/时序乱）
          if (longPressFiredRef.current) return
          setActionsOpen(true)
          // 没继续操作就 8 秒后自动收起
          pressTimerRef.current = window.setTimeout(
            () => setActionsOpen(false),
            8000,
          )
        }}
        onTouchStart={(e) => {
          clearPressTimer()
          longPressFiredRef.current = false
          // 按在编辑框里不启动长按（让用户在框内自由选择文字/粘贴）
          if ((e.target as HTMLElement).closest("input,textarea")) return
          const t = e.touches[0]
          pressStartRef.current = t ? { x: t.clientX, y: t.clientY } : null
          pressTimerRef.current = window.setTimeout(() => {
            longPressFiredRef.current = true
            suppressNextClickRef.current = true
            setActionsOpen(true)
            // 浮现瞬间轻震一下（不支持的设备静默跳过）
            try {
              navigator.vibrate?.(12)
            } catch {
              /* ignore */
            }
          }, 480)
        }}
        onTouchMove={(e) => {
          // 轻微抖动不算滑动（手指按稳前的颤动很常见，一刀切会把长按全取消）
          const start = pressStartRef.current
          const t = e.touches[0]
          if (start && t) {
            const dx = t.clientX - start.x
            const dy = t.clientY - start.y
            if (dx * dx + dy * dy > 144) clearPressTimer()
          } else {
            clearPressTimer()
          }
        }}
        onTouchEnd={() => {
          clearPressTimer()
          // 已浮现的操作条 4 秒后自动收起
          if (actionsOpen)
            pressTimerRef.current = window.setTimeout(() => setActionsOpen(false), 4000)
        }}
        onTouchCancel={clearPressTimer}
      >
        {/* 微信式侧边头像：她的在左、他的在右，比旧版稍大一档（h-11）；
            每条消息都显示。她的头像交互：PC 左键/手机长按 → 状态面板，
            PC 右键 → 记忆面板。群聊辅助角色的头像只作展示（无状态/记忆面板） */}
        {isAux ? (
          <div
            className="mr-2 mt-6 shrink-0 self-start"
            title={`${message.speaker} · 群聊里的辅助角色`}
          >
            {message.speakerAvatar ? (
              <img
                src={thumbUrl(message.speakerAvatar, 120)}
                alt={`${message.speaker}的头像`}
                loading="lazy"
                decoding="async"
                className="h-11 w-11 rounded-xl border border-border object-cover shadow-sm"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-base font-semibold text-secondary-foreground">
                {(message.speaker || "友").slice(0, 1)}
              </span>
            )}
          </div>
        ) : null}
        {!isUser && !isAux && message.templateId === "girlfriend" ? (
          <button
            type="button"
            title="左键看状态 · 右键看记忆"
            onClick={() => {
              // 长按抬手后的合成 click：面板已由长按打开，吞掉不重复触发
              if (statusLongPressFiredRef.current) return
              onShowStatus?.()
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              // 手机长按：状态面板长按已打开，这个合成事件只拦截不切页
              if (statusLongPressFiredRef.current) return
              if (onShowMemory) onShowMemory()
              else onShowStatus?.()
            }}
            onTouchStart={(e) => {
              // 拦住行级长按（否则操作条会抢走这次按压）
              e.stopPropagation()
              statusLongPressFiredRef.current = false
              const t = e.touches[0]
              statusPressStartRef.current = t
                ? { x: t.clientX, y: t.clientY }
                : null
              statusPressRef.current = window.setTimeout(() => {
                statusLongPressFiredRef.current = true
                try {
                  navigator.vibrate?.(12)
                } catch {
                  /* ignore */
                }
                onShowStatus?.()
              }, 480)
            }}
            onTouchMove={(e) => {
              const start = statusPressStartRef.current
              const t = e.touches[0]
              if (start && t) {
                const dx = t.clientX - start.x
                const dy = t.clientY - start.y
                if (dx * dx + dy * dy > 144) clearStatusPress()
              } else {
                clearStatusPress()
              }
            }}
            onTouchEnd={clearStatusPress}
            onTouchCancel={clearStatusPress}
            className="mr-2 mt-6 shrink-0 self-start"
          >
            {message.personaAvatar ? (
              <img
                src={thumbUrl(message.personaAvatar, 120)}
                alt={message.personaName || "她的头像"}
                loading="lazy"
                decoding="async"
                className="h-11 w-11 rounded-xl border border-primary/25 object-cover shadow-sm"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-base font-semibold text-primary">
                {(message.personaName || "念").slice(0, 1)}
              </span>
            )}
          </button>
        ) : null}
        <div
          className={cn(
            // 不写 w-full：宽度随文字多少自动收缩（短消息小气泡）；
            // 左右气泡统一不超过画面 70%。
            // 例外：纯照片消息（气泡不渲染）w-full 撑满列（仍受 70% 封顶）
            "relative flex min-w-0 flex-col gap-1 max-w-[min(70%,100%)]",
            standalonePhotos && !showBubble && "w-full",
            isUser
              ? message.userAvatarUrl
                ? "order-1 items-end"
                : "items-end"
              : "items-start",
          )}
        >
          {/* 头部行：每条消息都显示各自名字（连发也不省略）；模式/模型串仅
              非女友模板的助手行在非连发时展示 */}
          <div
            className={cn(
              "flex w-full min-w-0 max-w-full flex-wrap items-center gap-1.5 px-1",
              isUser && "justify-end",
            )}
          >
            {isUser && onEditIdentity ? (
              <button
                type="button"
                onClick={onEditIdentity}
                title="设置我的身份（称呼 / 头像 / 我怎么描述自己）"
                className="shrink-0 cursor-pointer rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary underline decoration-primary/40 decoration-dashed underline-offset-2 hover:bg-primary/25"
              >
                {message.userDisplayName || "你"}
              </button>
            ) : isAux ? (
              /* 群聊辅助角色的名牌：小头像 + 名字，与主角的 primary 徽章明显区分 */
              <span className="flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground shadow-sm">
                {message.speakerAvatar ? (
                  <img
                    src={thumbUrl(message.speakerAvatar, 60)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-4 w-4 rounded-full border border-border/60 object-cover"
                  />
                ) : (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">
                    {(message.speaker || "友").slice(0, 1)}
                  </span>
                )}
                {message.speaker}
              </span>
            ) : (
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-xs",
                isUser
                  ? "bg-primary/15 font-mono uppercase tracking-wider text-primary"
                  : message.templateId === "girlfriend"
                    ? "bg-primary/15 font-medium text-primary"
                    : "bg-secondary font-mono uppercase tracking-wider text-secondary-foreground",
              )}
            >
              {isUser
                ? message.userDisplayName || "你"
                : message.templateId === "girlfriend"
                  ? message.personaName || "念念"
                  : "H3"}
            </span>
            )}
            {!isUser && message.templateId !== "girlfriend" && !compact ? (
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {message.mode}
                {message.durationHint ? ` · ${message.durationHint}` : ""}
                {message.model ? ` · ${message.model}` : ""}
                {message.language
                  ? ` · ${message.language === "en" ? "EN" : "中文"}`
                  : ""}
              </span>
            ) : null}

            {isUser && branchLabel ? (
              <div className="ml-auto flex items-center gap-0.5 rounded-full border border-border/70 bg-card/80 px-1 py-0.5 text-xs text-muted-foreground shadow-sm">
                <button
                  type="button"
                  aria-label="上一个分支"
                  disabled={!canPrev}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (
                      !message.turnId ||
                      message.branchIndex == null ||
                      !onSwitchBranch
                    )
                      return
                    onSwitchBranch(message.turnId, message.branchIndex - 1)
                  }}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-primary/10 hover:text-primary disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[2.25rem] text-center font-mono tabular-nums">
                  {branchLabel}
                </span>
                <button
                  type="button"
                  aria-label="下一个分支"
                  disabled={!canNext}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (
                      !message.turnId ||
                      message.branchIndex == null ||
                      !onSwitchBranch
                    )
                      return
                    onSwitchBranch(message.turnId, message.branchIndex + 1)
                  }}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-primary/10 hover:text-primary disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {/* 独立照片消息：大圆角图卡直接排在对话流里（他发的靠右、她发的靠左），点开看大图 */}
          {standalonePhotos ? (
            <div
              className={cn(
                "flex w-full min-w-0 flex-wrap gap-2",
                isUser && "justify-end",
              )}
            >
              {standalonePhotos.map((url) =>
                isVideoUrl(url) ? (
                  <div
                    key={url}
                    className={cn(
                      "overflow-hidden rounded-2xl border border-border/70 bg-black shadow-md",
                      standalonePhotos && !showBubble
                        ? "w-full max-w-full"
                        : "w-[78%] min-w-[min(15rem,100%)] max-w-[20rem]",
                    )}
                  >
                    <video
                      src={url}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-[9/16] max-h-[70vh] w-full bg-black object-contain"
                    />
                  </div>
                ) : (
                  <button
                    key={url}
                    type="button"
                    title={
                      onQuoteImage
                        ? "点开看大图 · 右键/长按弹出引用菜单"
                        : "点开看大图"
                    }
                    onClick={() => {
                      // 长按引用刚触发过：吞掉抬手这一下合成 click，别顺势开灯盒
                      if (suppressQuoteClickRef.current) {
                        suppressQuoteClickRef.current = false
                        return
                      }
                      setLightboxUrl(url)
                    }}
                    onContextMenu={(e) => {
                      if (!onQuoteImage) return
                      // 图片上右键 = 弹出小菜单（不冒泡到行级操作条）
                      e.preventDefault()
                      e.stopPropagation()
                      clearQuotePress()
                      if (quotePressFiredRef.current) {
                        // 手机长按已弹过菜单：只吞掉紧随的合成菜单，不重复弹
                        quotePressFiredRef.current = false
                        return
                      }
                      setPhotoMenu({ url, x: e.clientX, y: e.clientY })
                    }}
                    onTouchStart={(e) => {
                      if (!onQuoteImage) return
                      // 图片上长按 = 弹小菜单：拦下行级长按（那是呼出操作条的）
                      e.stopPropagation()
                      clearQuotePress()
                      quotePressFiredRef.current = false
                      const t = e.touches[0]
                      quotePressStartRef.current = t
                        ? { x: t.clientX, y: t.clientY }
                        : null
                      quotePressRef.current = window.setTimeout(() => {
                        quotePressFiredRef.current = true
                        suppressQuoteClickRef.current = true
                        const p = quotePressStartRef.current
                        setPhotoMenu({
                          url,
                          x: p?.x ?? 0,
                          y: p?.y ?? 0,
                        })
                        // 触发瞬间轻震一下（不支持的设备静默跳过）
                        try {
                          navigator.vibrate?.(12)
                        } catch {
                          /* ignore */
                        }
                      }, 480)
                    }}
                    onTouchMove={(e) => {
                      // 轻微抖动不算长按；滑动滚列表时取消引用计时
                      const start = quotePressStartRef.current
                      const t = e.touches[0]
                      if (start && t) {
                        const dx = t.clientX - start.x
                        const dy = t.clientY - start.y
                        if (dx * dx + dy * dy > 144) clearQuotePress()
                      }
                    }}
                    onTouchEnd={(e) => {
                      e.stopPropagation()
                      clearQuotePress()
                    }}
                    onTouchCancel={() => clearQuotePress()}
                    className={cn(
                      "block aspect-[2/3] overflow-hidden rounded-2xl border border-border/70 bg-card shadow-md transition [-webkit-touch-callout:none] hover:ring-2 hover:ring-primary/50",
                      standalonePhotos && !showBubble
                        ? "w-full max-w-full"
                        : "w-[78%] min-w-[min(15rem,100%)] max-w-[20rem]",
                    )}
                  >
                    <img
                      src={thumbUrl(url, 480)}
                      alt="她发来的照片"
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        const t = e.currentTarget
                        if (t.dataset.fb !== "1") {
                          t.dataset.fb = "1"
                          t.src = url
                        }
                      }}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ),
              )}
            </div>
          ) : null}

          {/* 成片预留位：任务已提交、成片还在生成——位置已 100% 占好；
              失败时保留位置、显示点我重试 */}
          {message.imagePending || (message.failed && message.imageJobId) ? (
            <button
              type="button"
              disabled={message.imagePending}
              onClick={() => {
                if (message.imagePending || !onRetryImage) return
                onRetryImage(message.id)
              }}
              className={cn(
                "block w-full overflow-hidden rounded-2xl border transition",
                message.imageKind === "video" ? "aspect-[9/16] max-w-[16rem]" : "aspect-[3/4] max-w-[18rem]",
                message.imagePending
                  ? "border-primary/30 bg-primary/5"
                  : "border-destructive/40 bg-destructive/5 hover:border-destructive",
              )}
            >
              <span className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
                {message.imagePending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span className="text-xs font-medium text-primary">
                      {message.imageKind === "video" ? "她正在拍视频…" : "她正在拍照…"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      位置已经留好，成片马上就来
                    </span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-5 w-5 text-destructive" />
                    <span className="text-xs font-medium text-destructive">
                      没拍好，点我重试
                    </span>
                  </>
                )}
              </span>
            </button>
          ) : null}

          {/* 动作旁白面板（/action）：镜头视角的情景描述，独立样式、不是她说的话 */}
          {message.narration ? (
            <div className="w-full rounded-2xl border border-dashed border-primary/35 bg-primary/5 px-3.5 py-2.5 shadow-sm">
              <p className="flex items-center gap-1 text-[11px] font-medium text-primary">
                <Clapperboard className="h-3 w-3" />
                情景旁白 · 描述刚刚发生的事
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-xs italic leading-relaxed text-foreground/85">
                {message.content}
              </p>
            </div>
          ) : null}

          {/* 部位首次登顶剧情卡：这一刻的定格，一生只出现一次 */}
          {message.peakEvent ? (() => {
            const head = /^【(.+?)】/.exec(message.content)
            const title = head?.[1] ?? "初开之极"
            const bodyText = head ? message.content.slice(head[0].length) : message.content
            return (
              <div className="w-full overflow-hidden rounded-2xl border border-primary/40 bg-primary/10 shadow-md">
                <div className="flex items-center gap-1.5 border-b border-primary/25 bg-primary/15 px-3.5 py-1.5">
                  <Sparkles className="h-3 w-3 text-primary" />
                  <span className="text-[11px] font-semibold text-primary">
                    {title} · 一生一次
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words px-3.5 py-2.5 text-xs font-medium italic leading-relaxed text-card-foreground">
                  {bodyText}
                </p>
              </div>
            )
          })() : null}

          {showBubble && !message.narration && !message.peakEvent ? (
          <div
            className={cn(
              "relative w-full min-w-0 max-w-full overflow-hidden rounded-[1.2rem] border px-3 py-2.5 shadow-sm",
              isUser
                ? // 白天主色；黑夜：微灰白底 + 深字（--bubble-user）
                  "bubble-user rounded-br-md border-primary/25 shadow-md dark:border-border/70 dark:shadow-sm"
                : isFailed
                  ? "rounded-bl-md border-destructive/40 bg-destructive/10 text-destructive"
                  : isAux
                    ? // 群聊辅助角色：secondary 系实心底色，与主角的半透明气泡区分
                      "rounded-bl-md border-border bg-secondary text-secondary-foreground"
                    : "rounded-bl-md border-border/80 bg-secondary/50 text-card-foreground",
            )}
          >
            {isPending ? (
              <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                {/* 思考阶段静默只转动画；genPhase 非空（如「对方正在输入…」）才显示文案 */}
                {pendingHint ? (
                  <span className="min-w-0 truncate">{pendingHint}</span>
                ) : null}
              </div>
            ) : (
              <div className="min-w-0 max-w-full space-y-2">
                {/* 正文区：高度随文本自然增长（气泡尺寸=内容尺寸），整页滚动交给
                    消息列表——旧的 22vh 内部滚动框会让长回复"气泡不长个"，
                    尺寸与文本量脱节 */}
                <div className="max-w-full space-y-2 overflow-x-hidden pr-0.5">
                  {message.imageUrls &&
                  message.imageUrls.length > 0 &&
                  !standalonePhotos ? (
                    <div className="flex flex-wrap gap-1.5">
                      {message.imageUrls.map((url) => (
                        <button
                          key={url}
                          type="button"
                          title="点开看大图"
                          onClick={() => setLightboxUrl(url)}
                          className="block aspect-[2/3] w-[67.5%] max-w-[18rem] overflow-hidden rounded-md border border-border/60 bg-background/20 transition hover:ring-2 hover:ring-primary/50"
                        >
                          <img
                            src={thumbUrl(url, 480)}
                            alt="她发来的照片"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              const t = e.currentTarget
                              if (t.dataset.fb !== "1") {
                                t.dataset.fb = "1"
                                t.src = url
                              }
                            }}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <MessageBody content={message.content} isUser={isUser} />
                  {/* 引用的聊天旧图：显示在他这条消息下方（引用 + 小缩略图，点开看大图） */}
                  {isUser && message.quotedImageUrl ? (
                    <button
                      type="button"
                      title="点开看大图"
                      onClick={() =>
                        setLightboxUrl(message.quotedImageUrl as string)
                      }
                      className="flex w-fit max-w-full items-center gap-1.5 rounded-lg border border-border/50 bg-background/25 px-1.5 py-1 text-[11px] text-[hsl(var(--bubble-user-fg)/0.75)] transition hover:border-primary/40"
                    >
                      <Quote className="h-3 w-3 shrink-0" />
                      <span className="shrink-0">引用</span>
                      <img
                        src={thumbUrl(message.quotedImageUrl, 120)}
                        alt="引用的图片"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const t = e.currentTarget
                          if (t.dataset.fb !== "1") {
                            t.dataset.fb = "1"
                            t.src = message.quotedImageUrl as string
                          }
                        }}
                        className="h-8 w-8 shrink-0 rounded object-cover"
                      />
                    </button>
                  ) : null}
                  {isUser && message.selectedChoice ? (
                    <p className="text-xs text-[hsl(var(--bubble-user-fg)/0.75)]">
                      已选：{message.selectedChoice}
                    </p>
                  ) : null}
                </div>
                {!isUser &&
                message.choices &&
                message.choices.length > 0 &&
                !isFailed ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs text-muted-foreground">
                      点选后：可合成完整提示词送 H3，或继续推演下一轮
                    </p>
                    {message.choices.map((choice, i) => {
                      const selected = message.selectedChoice === choice
                      return (
                        <button
                          key={`${message.id}-c-${i}`}
                          type="button"
                          onClick={() => {
                            setChoiceCustomMode(false)
                            setCustomChoiceText("")
                            setChoicePicker(choice)
                          }}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-left text-sm leading-snug transition focus-visible:shadow-[var(--focus-ring)] disabled:opacity-60",
                            selected
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-background/70 text-foreground hover:border-primary/50 hover:bg-primary/5",
                          )}
                        >
                          <span className="mr-1.5 font-mono text-xs text-primary">
                            {String.fromCharCode(65 + i)}
                          </span>
                          {choice}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      disabled={isGenerating || isUploading}
                      onClick={() => {
                        setChoiceCustomMode(true)
                        setCustomChoiceText("")
                        setChoicePicker("")
                      }}
                      className="rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-left text-sm leading-snug text-primary transition hover:border-primary hover:bg-primary/10 focus-visible:shadow-[var(--focus-ring)] disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <PenLine className="h-3.5 w-3.5 shrink-0" />
                        自定义选项…
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            )}

            {/* 自动推理：她替你想好的候选，分两组显示——
                「可以这样回她」= 直接发出去的对话；「或直接做点什么」= /action 动作轮
                （会先出旁白再出她的反应）。每条带趋势标记：选了之后她的好感大致升/平/降 */}
            {!isUser &&
            message.suggestReplies &&
            message.suggestReplies.length > 0 &&
            onPickSuggestion
              ? (() => {
                  const picks = message.suggestReplies!
                  const chats = picks.filter((s) => s.kind !== "action")
                  const actions = picks.filter((s) => s.kind === "action")
                  const moodMark = (mood: string) =>
                    mood === "up" ? (
                      <TrendingUp className="h-3 w-3 shrink-0 text-primary" />
                    ) : mood === "down" ? (
                      <TrendingDown className="h-3 w-3 shrink-0 text-destructive" />
                    ) : (
                      <Minus className="h-3 w-3 shrink-0 text-muted-foreground" />
                    )
                  return (
                    <div className="mt-1.5 w-full">
                      {/* 折叠态：只占一行的小胶囊，点开后才展示候选，
                          不让成排按钮挤压对话阅读 */}
                      <button
                        type="button"
                        aria-expanded={suggestOpen}
                        onClick={() => setSuggestOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs text-primary transition hover:bg-primary/20 focus-visible:shadow-[var(--focus-ring)]"
                      >
                        <Sparkles className="h-3 w-3" />
                        {suggestOpen
                          ? "收起回复建议"
                          : `帮你想好了 ${picks.length} 条回复`}
                        <ChevronDown
                          className={cn(
                            "h-3 w-3 transition",
                            suggestOpen && "rotate-180",
                          )}
                        />
                      </button>
                      {suggestOpen ? (
                      <div className="mt-1.5 space-y-1.5">
                      {chats.length > 0 ? (
                        <div className="flex w-full flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Sparkles className="h-3 w-3" />
                            可以这样回她
                          </span>
                          {chats.map((s, i) => (
                            <button
                              key={`chat-${i}`}
                              type="button"
                              title="点一下直接发给她"
                              onClick={() => onPickSuggestion(suggestReplyToText(s))}
                              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs text-primary transition hover:bg-primary/20 focus-visible:shadow-[var(--focus-ring)]"
                            >
                              {moodMark(s.mood)}
                              {s.text}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {actions.length > 0 ? (
                        <div className="flex w-full flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Zap className="h-3 w-3" />
                            或直接做点什么
                          </span>
                          {actions.map((s, i) => (
                            <button
                              key={`action-${i}`}
                              type="button"
                              title="以动作发出：先看现场旁白，再看她的反应"
                              onClick={() => onPickSuggestion(suggestReplyToText(s))}
                              className="inline-flex items-center gap-1 rounded-xl border border-dashed border-border bg-secondary/40 px-3 py-1 text-xs text-foreground transition hover:border-primary/60 hover:bg-primary/5 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
                            >
                              {moodMark(s.mood)}
                              {s.text}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      </div>
                      ) : null}
                    </div>
                  )
                })()
              : null}
          </div>
          ) : null}

          {/* 临时调试：本条回复的生成管线痕迹（不落盘，刷新即丢；查完回复逻辑可整块移除） */}
          {!isUser && !isPending && message.debugTrace ? (
            <div className="mt-1.5 max-w-full">
              <button
                type="button"
                onClick={() => setDebugOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
              >
                <Bug className="h-3 w-3" />
                回复思考过程（临时）
                <ChevronDown
                  className={cn("h-3 w-3 transition", debugOpen && "rotate-180")}
                />
              </button>
              {debugOpen ? (
                <div className="mt-1 space-y-2 rounded-xl border border-dashed border-primary/40 bg-secondary/30 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
                      实际模型：{message.debugTrace.model || "未知"}
                    </span>
                    {message.debugTrace.modelSelected ? (
                      <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">
                        原选 {message.debugTrace.modelSelected} · 被自动升档
                      </span>
                    ) : null}
                    <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">
                      技能包：{message.debugTrace.skill || "内置"}
                    </span>
                    {message.debugTrace.systemChars ? (
                      <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">
                        系统提示 {message.debugTrace.systemChars} 字
                      </span>
                    ) : null}
                    {message.debugTrace.llmMs ? (
                      <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">
                        生成耗时 {(message.debugTrace.llmMs / 1000).toFixed(1)} 秒
                      </span>
                    ) : null}
                    {message.debugTrace.segments ? (
                      <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">
                        连发 {message.debugTrace.segments} 段
                      </span>
                    ) : null}
                  </div>
                  {message.debugTrace.emo ||
                  message.debugTrace.scene ||
                  message.debugTrace.outfit ? (
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {message.debugTrace.emo ? (
                        <span>情绪标：{message.debugTrace.emo}</span>
                      ) : null}
                      {message.debugTrace.scene ? (
                        <span>场景标：{message.debugTrace.scene}</span>
                      ) : null}
                      {message.debugTrace.outfit ? (
                        <span>穿着标：{message.debugTrace.outfit}</span>
                      ) : null}
                    </div>
                  ) : null}
                  {message.debugTrace.statusRules ? (
                    <div>
                      <p className="font-medium text-primary">
                        内置好感度规范·本轮条件约束（注入每轮尾令）
                      </p>
                      <pre className="mt-0.5 whitespace-pre-wrap break-words rounded-lg border border-primary/25 bg-primary/5 p-2 font-sans text-primary/90">
                        {message.debugTrace.statusRules}
                      </pre>
                    </div>
                  ) : null}
                  {message.debugTrace.turnCard ? (
                    <div>
                      <p className="font-medium text-foreground/80">
                        轮前记忆卡（注入上下文末尾）
                      </p>
                      <pre className="mt-0.5 whitespace-pre-wrap break-words rounded-lg bg-background/70 p-2 font-sans">
                        {message.debugTrace.turnCard}
                      </pre>
                    </div>
                  ) : null}
                  {message.debugTrace.rawOutput ? (
                    <div>
                      <p className="font-medium text-foreground/80">
                        模型原始输出（剥尾标前）
                      </p>
                      <pre className="mt-0.5 whitespace-pre-wrap break-words rounded-lg bg-background/70 p-2 font-sans">
                        {message.debugTrace.rawOutput}
                      </pre>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 组尾操作行：连发一组只在最后一条气泡底部出现。
              左侧「帮我想怎么回」（再点换一批）、右侧朗读整组；播放中再点=停止 */}
          {!isUser && !isPending && (
            ((groupSpeak && groupSpeak.text && onSpeak) ||
              (onRequestSuggestReplies && !isAux))
          ) ? (
            <div className="mt-1 flex items-center justify-end gap-1">
              {onRequestSuggestReplies && !isAux ? (
                <button
                  type="button"
                  title="帮我想好 5 条怎么回（网聊 5 句对话，面对面 3 句+2 个动作），再点换一批"
                  aria-label="生成回复建议"
                  disabled={suggestRepliesBusy}
                  onClick={() => onRequestSuggestReplies(message.id)}
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium transition disabled:opacity-40",
                    suggestRepliesBusy
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-primary",
                  )}
                >
                  {suggestRepliesBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  帮我想怎么回
                </button>
              ) : null}
              {groupSpeak && groupSpeak.text && onSpeak ? (
                <button
                  type="button"
                  title={
                    speakingId === message.id
                      ? "停止朗读这一组"
                      : ttsBusy
                        ? "上一条语音还在准备中…"
                        : isAux
                          ? `听${message.speaker}把这组话连起来读完`
                          : "听她把这组话连起来读完"
                  }
                  aria-label="朗读这一组回复"
                  disabled={ttsBusy && speakingId !== message.id}
                  onClick={() => {
                    if (speakingId === message.id) {
                      onStopSpeak?.()
                      return
                    }
                    onSpeak(
                      message.id,
                      groupSpeak.text,
                      groupSpeak.emotion,
                      message.speaker,
                    )
                  }}
                  className={cn(
                    "inline-flex h-6 w-6 items-center justify-center rounded-full transition disabled:opacity-40",
                    speakingId === message.id
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-primary",
                  )}
                >
                  {ttsBusy && speakingId !== message.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : speakingId === message.id ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* 操作条：悬浮在气泡右上角不占气泡高度；触屏长按 / PC 右键才现身，点别处或几秒后收起 */}
          {!isPending ? (
            <div
              className={cn(
                "absolute right-0 top-2.5 z-30 flex items-center gap-1 rounded-xl border border-border/80 bg-card/95 p-1 shadow-lg backdrop-blur-sm transition-opacity",
                actionsOpen
                  ? "pointer-events-auto opacity-100"
                  : "pointer-events-none opacity-0",
              )}
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                  {message.content ? (
                    <IconAction
                      title="全屏查看"
                      tone="ghost"
                      onClick={() => setReadingOpen(true)}
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </IconAction>
                  ) : null}

                  {(isUser && message.canEdit) ||
                  (!isUser && isChat && !isFailed && message.content) ? (
                    <IconAction
                      title={isChat ? "编辑并重新发送" : "编辑后生成新分支"}
                      tone="ghost"
                      onClick={() => {
                        setEditText(message.content)
                        setEditing(true)
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </IconAction>
                  ) : null}

                  {!isUser &&
                  isChat &&
                  message.canRegenerate &&
                  onRegenerateChat ? (
                    <IconAction
                      title="重新生成这条回复"
                      onClick={() => onRegenerateChat(message.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </IconAction>
                  ) : null}

                  {!isUser &&
                  isChat &&
                  message.canSendToH3 &&
                  onSendAssistantToH3 ? (
                    <IconAction
                      title="把这条内容送去 H3 反推画面提示词"
                      tone="primary"
                      onClick={() => onSendAssistantToH3(message.id)}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </IconAction>
                  ) : null}

                </div>

                {/* 复制对双方气泡都可用（用户消息同样需要长按/右键呼出后复制） */}
                {!isFailed && message.content ? (
                  <IconAction
                    title={copied ? "已复制到剪贴板" : "复制全文"}
                    onClick={() => onCopy(message.id, message.content)}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </IconAction>
                ) : null}
              </div>
            ) : null}
          </div>
        {/* 他的头像：贴在自己气泡右侧，点头像或名字都能改身份 */}
        {isUser && message.userAvatarUrl ? (
          <button
            type="button"
            onClick={onEditIdentity}
            title={onEditIdentity ? "设置我的身份（称呼 / 头像 / 我怎么描述自己）" : undefined}
            className={cn(
              "order-2 ml-2 mt-6 shrink-0 self-start",
              onEditIdentity && "cursor-pointer",
            )}
          >
            <img
              src={thumbUrl(message.userAvatarUrl, 120)}
              alt={message.userDisplayName || "我的头像"}
              loading="lazy"
              decoding="async"
              className="h-11 w-11 rounded-xl border border-primary/25 object-cover shadow-sm"
            />
          </button>
        ) : null}
        </div>

      <Dialog open={readingOpen} onOpenChange={setReadingOpen}>
        <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden rounded-none border-border bg-background p-0 text-foreground shadow-2xl sm:rounded-none left-[50%] top-[50%]">
          <DialogHeader className="shrink-0 border-b border-border/80 px-4 py-3 text-left sm:px-6">
            <DialogTitle className="font-display text-lg title-ink-solid !inline-flex">
              {isUser
                ? "你的提问"
                : isAux
                  ? `${message.speaker}说的话`
                  : message.templateId === "girlfriend"
                    ? `${message.personaName || "念念"}说的话`
                    : "H3 的回答"}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {message.mode}
              {message.durationHint ? ` · ${message.durationHint}` : ""}
              {message.model ? ` · ${message.model}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-8">
            <div className="mx-auto w-full max-w-4xl space-y-5">
              {message.imageUrls && message.imageUrls.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {message.imageUrls.map((url) =>
                    isVideoUrl(url) ? (
                      <video
                        key={url}
                        src={url}
                        controls
                        playsInline
                        preload="metadata"
                        className="aspect-[9/16] max-h-[60vh] w-full max-w-xs rounded-xl border border-border/70 bg-black object-contain"
                      />
                    ) : (
                      <button
                        key={url}
                        type="button"
                        title="点开看大图"
                        onClick={() => setLightboxUrl(url)}
                        className="block aspect-[2/3] w-28 overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm transition hover:ring-2 hover:ring-primary/50"
                      >
                        <img
                          src={thumbUrl(url, 480)}
                          alt="她发来的照片"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            const t = e.currentTarget
                            if (t.dataset.fb !== "1") {
                              t.dataset.fb = "1"
                              t.src = url
                            }
                          }}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ),
                  )}
                </div>
              ) : null}
              <div className="rounded-2xl border border-border/80 bg-card/70 p-4 shadow-sm sm:p-6">
                <MessageBody content={message.content} isUser={isUser} />
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editing}
        onOpenChange={(open) => {
          if (!open) closeEdit()
          else setEditing(true)
        }}
      >
          <DialogContent
            className={cn(
              "flex h-[100dvh] max-h-[100dvh] w-screen max-w-none translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden rounded-none border-border bg-background p-0 text-foreground shadow-2xl sm:rounded-none",
              "left-[50%] top-[50%]",
            )}
          >
            <DialogHeader className="shrink-0 border-b border-border/80 px-4 py-3 text-left sm:px-6">
              <DialogTitle className="font-display text-lg title-ink-solid !inline-flex">
                {isChat
                  ? isUser
                    ? "编辑并重新发送"
                    : "编辑后重新生成"
                  : "编辑并发送分支"}
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                {isChat
                  ? isUser
                    ? "修改后会从这条消息起重新生成，后面的回复会被替换。"
                    : "把助手内容改成你的修订说明后发送，会从这里起重新生成后续。"
                  : "修改后发送会新增一条分支，可用 1/2、2/2 来回切换；取消则回到原来的气泡。"}
              </DialogDescription>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span className="rounded-full border border-border bg-card px-2 py-0.5">
                  {message.mode}
                </span>
                {message.durationHint ? (
                  <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono">
                    {message.durationHint}
                  </span>
                ) : null}
                {message.model ? (
                  <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
                    {message.model}
                  </span>
                ) : null}
              </div>
            </DialogHeader>

            <div
              className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 py-4 sm:px-6"
              {...(canAttachInEdit ? editDrag : {})}
            >
              {dragOverEdit ? (
                <div className="pointer-events-none absolute inset-4 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-primary/15 backdrop-blur-[1px]">
                  <span className="rounded-full border border-primary/40 bg-background/95 px-4 py-2 text-sm font-medium text-primary shadow-sm">
                    松开以上传参考图
                  </span>
                </div>
              ) : null}

              {editImageUrls.length > 0 || canAttachInEdit ? (
                <div className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1">
                  {editImageUrls.map((url) => (
                    <div
                      key={url}
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-card shadow-sm"
                    >
                      <img
                        src={thumbUrl(url, 200)}
                        alt="参考图"
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                      {canAttachInEdit ? (
                        <button
                          type="button"
                          aria-label="移除参考图"
                          disabled={editUploading || isUploading}
                          onClick={() =>
                            setEditImageUrls((prev) =>
                              prev.filter((u) => u !== url),
                            )
                          }
                          className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-background/90 text-muted-foreground shadow-sm hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {canAttachInEdit && editImageUrls.length < 4 ? (
                    <button
                      type="button"
                      disabled={editUploading || isUploading}
                      onClick={() => editFileInputRef.current?.click()}
                      className="inline-flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-primary/40 bg-primary/5 text-primary transition hover:bg-primary/10 disabled:opacity-50"
                    >
                      {editUploading || isUploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                      <span className="text-xs">加图</span>
                    </button>
                  ) : null}
                  <input
                    ref={editFileInputRef}
                    type="file"
                    accept="image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void appendEditImages(e.target.files)
                      }
                      e.target.value = ""
                    }}
                  />
                </div>
              ) : null}

              <textarea
                ref={textareaRef}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                placeholder={
                  canAttachInEdit
                    ? "在此编辑内容，可拖入图片；发送后生成新分支…"
                    : "在此编辑内容，发送后生成新分支…"
                }
                className={cn(
                  // select-text 豁免气泡行级的 select-none（长按呼出操作条防误选手势），编辑框内照常可选能复制
                  "min-h-0 w-full flex-1 resize-none select-text rounded-2xl border bg-card px-4 py-3 font-sans text-base leading-relaxed text-foreground shadow-md outline-none placeholder:text-muted-foreground focus-visible:shadow-[var(--focus-ring)]",
                  dragOverEdit ? "border-primary" : "border-border",
                )}
                onPaste={handleEditPaste}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault()
                    if (
                                            (editText.trim() || editImageUrls.length > 0)
                    ) {
                      submitEdit()
                    }
                  }
                }}
              />
            </div>

            <div className="shrink-0 border-t border-border/80 bg-background/95 px-4 py-3 backdrop-blur-md sm:px-6">
              <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
                <p className="hidden text-xs text-muted-foreground sm:block">
                  {canAttachInEdit
                    ? "可拖入图片 · Ctrl/⌘ + Enter 发送"
                    : "Ctrl/⌘ + Enter 发送分支"}
                </p>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeEdit}
                    className="inline-flex h-11 items-center justify-center rounded-2xl border border-border/80 bg-card shadow-sm px-4 text-sm text-foreground shadow-sm transition hover:border-primary/40 focus-visible:shadow-[var(--focus-ring)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={
                                            editUploading ||
                      isUploading ||
                      (!editText.trim() && !editImageUrls.length)
                    }
                    onClick={submitEdit}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-md transition hover:opacity-95 focus-visible:shadow-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <SendHorizontal className="h-4 w-4" />
                    )}
                    {isChat ? "发送并重新生成" : "发送分支"}
                  </button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>

      <Dialog
        open={choicePicker != null}
        onOpenChange={(open) => {
          if (!open) {
            setChoicePicker(null)
            setChoiceCustomMode(false)
            setCustomChoiceText("")
          }
        }}
      >
        <DialogContent className="max-w-md border-border bg-card text-foreground sm:rounded-2xl">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-lg title-ink-solid !inline-flex">
              {choiceCustomMode ? "自定义走向" : "选择下一步"}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {choiceCustomMode
                ? "写下你想要的后续走向，再决定送去 H3 或继续推演。"
                : "已选走向会连同上下文与参考图一起处理。"}
            </DialogDescription>
          </DialogHeader>
          {choicePicker != null ? (
            <div className="space-y-3">
              {choiceCustomMode ? (
                <textarea
                  value={customChoiceText}
                  onChange={(e) => setCustomChoiceText(e.target.value)}
                  placeholder="例如：她突然停住，回头看我一眼，语气却更软了…"
                  rows={4}
                  className="w-full resize-y rounded-xl border border-border bg-background/70 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition placeholder:text-muted-foreground focus-visible:border-primary focus-visible:shadow-[var(--focus-ring)]"
                  autoFocus
                />
              ) : (
                <div className="rounded-xl border border-border bg-background/70 px-3 py-2.5 text-sm leading-relaxed text-foreground">
                  {choicePicker}
                </div>
              )}
              <button
                type="button"
                disabled={
                  !onSendChoiceToH3 ||
                  (choiceCustomMode
                    ? !customChoiceText.trim()
                    : !choicePicker.trim())
                }
                onClick={() => {
                  const choice = choiceCustomMode
                    ? customChoiceText.trim()
                    : choicePicker.trim()
                  if (!choice || !onSendChoiceToH3) return
                  onSendChoiceToH3(message.id, choice)
                  setChoicePicker(null)
                  setChoiceCustomMode(false)
                  setCustomChoiceText("")
                }}
                className="flex w-full items-start gap-3 rounded-xl border border-primary/40 bg-primary/10 px-3 py-3 text-left transition hover:bg-primary/15 disabled:opacity-40"
              >
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  <span className="block text-sm font-medium text-primary">
                    发送 H3 反推
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    保留基础设定与已选剧情，合成完整画面提示词后送入当前反推模式
                  </span>
                </span>
              </button>
              <button
                type="button"
                disabled={
                  !onContinuePlot ||
                  (choiceCustomMode
                    ? !customChoiceText.trim()
                    : !choicePicker.trim())
                }
                onClick={() => {
                  const choice = choiceCustomMode
                    ? customChoiceText.trim()
                    : choicePicker.trim()
                  if (!choice || !onContinuePlot) return
                  onContinuePlot(message.id, choice)
                  setChoicePicker(null)
                  setChoiceCustomMode(false)
                  setCustomChoiceText("")
                }}
                className="flex w-full items-start gap-3 rounded-2xl border border-border/80 bg-card shadow-sm px-3 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 disabled:opacity-40"
              >
                <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    选择并继续推演剧情
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    沿该走向继续发展，并给出下一轮选项
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setChoicePicker(null)
                  setChoiceCustomMode(false)
                  setCustomChoiceText("")
                }}
                className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground transition hover:text-foreground"
              >
                取消
              </button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* 图片右键/长按小菜单：引用为参考图 / 点开看大图；点空白处（全屏透明层）收起 */}
      {photoMenu ? (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={() => setPhotoMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault()
              setPhotoMenu(null)
            }}
          />
          <div
            className="fixed z-[61] w-40 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg animate-in fade-in zoom-in-95 duration-100"
            style={{
              left: Math.max(
                8,
                Math.min(photoMenu.x, window.innerWidth - 168),
              ),
              top: Math.max(8, Math.min(photoMenu.y, window.innerHeight - 104)),
            }}
          >
            <button
              type="button"
              onClick={() => {
                onQuoteImage?.(photoMenu.url)
                setPhotoMenu(null)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-card-foreground transition hover:bg-primary/10 hover:text-primary"
            >
              <Quote className="h-4 w-4 shrink-0" />
              引用为参考图
            </button>
            <button
              type="button"
              onClick={() => {
                setLightboxUrl(photoMenu.url)
                setPhotoMenu(null)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-card-foreground transition hover:bg-primary/10 hover:text-primary"
            >
              <Maximize2 className="h-4 w-4 shrink-0" />
              点开看大图
            </button>
          </div>
        </>
      ) : null}

      {/* 照片全屏灯盒：黑底大图；右上 X、点击任意处、下滑手势都能关闭 */}
      <Dialog open={!!lightboxUrl} onOpenChange={(o) => !o && setLightboxUrl(null)}>
        <DialogContent
          onClick={() => setLightboxUrl(null)}
          onTouchStart={(e) => {
            lightboxTouchRef.current = { y: e.touches[0].clientY }
          }}
          onTouchEnd={(e) => {
            const start = lightboxTouchRef.current
            lightboxTouchRef.current = null
            if (start && e.changedTouches[0].clientY - start.y > 80)
              setLightboxUrl(null)
          }}
          className="flex h-[100dvh] w-screen max-w-none -translate-x-1/2 -translate-y-1/2 flex-col gap-0 overflow-hidden rounded-none border-0 bg-black/95 p-0 shadow-none left-1/2 top-1/2 sm:max-w-none [&_button]:text-white [&_button]:opacity-80 [&_button:hover]:opacity-100"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>照片大图</DialogTitle>
            <DialogDescription>全屏查看这张照片</DialogDescription>
          </DialogHeader>
          {lightboxUrl ? (
            isVideoUrl(lightboxUrl) ? (
              <video
                src={lightboxUrl}
                controls
                autoPlay
                playsInline
                className="min-h-0 w-full flex-1 bg-black object-contain"
              />
            ) : (
              <>
                {/* eslint-disable-next-line jsx-a11y/img-redundant-alt */}
                <img
                  src={lightboxUrl}
                  alt="她发来的照片（大图）"
                  decoding="async"
                  className="min-h-0 w-full flex-1 object-contain"
                />
                {onQuoteImage ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onQuoteImage(lightboxUrl)
                      setLightboxUrl(null)
                    }}
                    className="mx-auto mb-5 mt-2 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-medium backdrop-blur-sm transition hover:bg-white/20"
                  >
                    <Quote className="h-4 w-4" />
                    引用这张图
                  </button>
                ) : null}
              </>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
})
