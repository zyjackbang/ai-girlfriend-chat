import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { buildGroupSpeakText } from "@/pages/Home/useHome"
import type {
  ChatBubble,
  EXAMPLE_PROMPTS,
  H3Mode,
} from "@/pages/Home/useHome"
import { ChatBubbleCard } from "@/components/home/ChatBubbleCard"
import { ChatEmptyState } from "@/components/home/ChatEmptyState"
import { cn } from "@/lib/utils"
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react"

type MessageThreadProps = {
  messages: ChatBubble[]
  copiedId: string | null
  onCopy: (id: string, content: string) => void
  examples: typeof EXAMPLE_PROMPTS
  onPickExample: (text: string, mode: H3Mode) => void
  modeHint: string
  listEndRef: RefObject<HTMLDivElement | null>
  /** 把本组件唯一的滚动动画入口注册出去：外层逻辑要滚底时调它，
   * 禁止再走原生 scrollIntoView（会连带滚动祖先容器 + 与内部 rAF 动画打架，整个界面抽动） */
  scrollApiRef?: MutableRefObject<((behavior?: ScrollBehavior) => void) | null>
  /** 把「定位到某条消息」入口注册出去：滚动到该消息并短暂高亮（图库定位原消息用） */
  messageFocusRef?: MutableRefObject<((id: string) => boolean) | null>
  isGenerating?: boolean
  /** 生成阶段文案（pending 气泡展示：空 = 静默只转动画 / 对方正在输入…） */
  genPhase?: string
  isUploading?: boolean
  onEditSend?: (turnId: string, text: string, imageUrls?: string[]) => void
  onSwitchBranch?: (turnId: string, branchIndex: number) => void
  onContinuePlot?: (messageId: string, choice: string) => void
  onSendChoiceToH3?: (messageId: string, choice: string) => void
  onSendAssistantToH3?: (messageId: string) => void
  onEditChatSend?: (
    messageId: string,
    text: string,
    imageUrls?: string[],
  ) => void
  onEditAssistantSend?: (messageId: string, text: string) => void
  onRegenerateChat?: (messageId: string) => void
  onUploadEditImages?: (files: FileList | File[]) => Promise<string[]>
  onSpeak?: (
    messageId: string,
    text: string,
    emotion?: string,
    speaker?: string,
  ) => void
  onStopSpeak?: () => void
  speakingId?: string | null
  /** 点自己气泡上的名字/头像 → 打开「我的身份」编辑 */
  onEditIdentity?: () => void
  /** 左键/长按她的头像 → 打开她的状态面板 */
  onShowGirlStatus?: () => void
  /** 右击她的头像 → 打开她的记忆面板 */
  onShowGirlMemory?: () => void
  /** 点选自动推理候选回复 → 直接发送 */
  onPickSuggestion?: (text: string) => void
  /** 组尾气泡上点击「帮我想怎么回」→ 以该气泡为锚点生成候选 */
  onRequestSuggestReplies?: (messageId: string) => void
  /** 回复建议生成中 */
  suggestRepliesBusy?: boolean
  /** 失败预留位点重试（按消息 id 就地复活） */
  onRetryImage?: (messageId: string) => void
  /** 聊天图片上的「引用」→ 挂起这张图，随下一条消息发出（仅可引用一张） */
  onQuoteImage?: (url: string) => void
  ttsBusy?: boolean
  emptyTitle?: string
  emptyBody?: string
}

type UserNode = {
  id: string
  index: number
  preview: string
}

/** 左侧导轨最多渲染的圆点数：节点再多也均匀抽样显示（首尾+当前必留），防止圆点列溢出聊天框 */
const MAX_RAIL_DOTS = 13

/** 消息窗口化渲染：只渲染最近 N 条，更早的由「查看更早的消息」按钮分页展开。
 *  800+ 条消息全量渲染会让低端设备直接卡死打不开页面（InPrivate 空数据能开、
 *  正常标签拉到大账号快照就挂的根源），窗口化后首屏渲染量恒定 */
const INITIAL_WINDOW = 80
const WINDOW_STEP = 80

/** 贴底后的补探测点（ms）：覆盖移动端迟到的布局变化（长文排版/图片/键盘收展） */

function previewText(content: string, max = 18): string {
  const t = content.replace(/\s+/g, " ").trim()
  if (!t) return "（附图提问）"
  return t.length > max ? `${t.slice(0, max)}…` : t
}

/** 微信式时间：今天只到时分，昨天带前缀，更早带日期 */
function formatMsgTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`
  if (d.toDateString() === now.toDateString()) return hm
  const yest = new Date(now)
  yest.setDate(now.getDate() - 1)
  if (d.toDateString() === yest.toDateString()) return `昨天 ${hm}`
  if (d.getFullYear() === now.getFullYear())
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
}

/** 距上一条超过 5 分钟才值得插一条时间分隔 */
const TIME_GAP_MS = 5 * 60 * 1000

export function MessageThread({
  messages: allMessages,
  copiedId,
  onCopy,
  examples,
  onPickExample,
  modeHint,
  listEndRef,
  scrollApiRef,
  messageFocusRef,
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
  onStopSpeak,
  speakingId,
  onEditIdentity,
  onShowGirlStatus,
  onShowGirlMemory,
  onPickSuggestion,
  onRequestSuggestReplies,
  suggestRepliesBusy = false,
  onRetryImage,
  onQuoteImage,
  ttsBusy,
  emptyTitle,
  emptyBody,
}: MessageThreadProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const contentWrapRef = useRef<HTMLDivElement | null>(null)
  const railTrackRef = useRef<HTMLDivElement | null>(null)

  // ── 窗口化渲染：只挂载从 startIndex 起的尾部消息，其余留在内存不渲染 DOM。
  //    千条级会话全量渲染会让移动端浏览器直接卡死（打不开页面 / 无响应），
  //    窗口化后首屏渲染量恒定。新消息追加时 startIndex 不变，窗口只向下生长、
  //    头部不滑动——所以正常聊天/生成期不会因窗口位移触发误判；用户向上翻时
  //    点顶部按钮分页展开（prepend），展开时按高度差补偿 scrollTop，画面纹丝不动 ──
  const [startIndex, setStartIndex] = useState(() =>
    Math.max(0, allMessages.length - INITIAL_WINDOW),
  )
  // 展开窗口（往头部插入更早消息）的标记：结构键必然变化，boot effect 见它
  //  跳过「整列表被替换→滚底」分支，改为按高度差锚定当前视口
  const prependGuardRef = useRef<{ prevHeight: number; prevTop: number } | null>(
    null,
  )
  // 会话切换检测：allMessages 头部 id 变了 = 换会话/云端并档，窗口复位到尾部首屏
  const headMsgId = allMessages[0]?.id ?? ""
  const lastHeadMsgIdRef = useRef(headMsgId)
  if (lastHeadMsgIdRef.current !== headMsgId) {
    lastHeadMsgIdRef.current = headMsgId
    const freshStart = Math.max(0, allMessages.length - INITIAL_WINDOW)
    if (startIndex !== freshStart) setStartIndex(freshStart)
  }
  const clampedStart = Math.min(startIndex, Math.max(0, allMessages.length - 1))
  const startIndexRef = useRef(clampedStart)
  startIndexRef.current = clampedStart
  // 定位到窗口外消息的两段式跳转：先展开窗口，渲染完成后补滚动
  const pendingFocusIdRef = useRef<string | null>(null)
  const messages = useMemo(
    () => (clampedStart > 0 ? allMessages.slice(clampedStart) : allMessages),
    [allMessages, clampedStart],
  )
  const hiddenCount = clampedStart
  const loadEarlier = useCallback(() => {
    const root = scrollRef.current
    prependGuardRef.current = {
      prevHeight: root?.scrollHeight ?? 0,
      prevTop: root?.scrollTop ?? 0,
    }
    setStartIndex((s) => Math.max(0, s - WINDOW_STEP))
  }, [])

  const [activeNodeId, setActiveNodeId] = useState<string | null>(null)
  // ref 镜像：effect 里只想读当前值不想订阅它——activeNodeId 留在 deps 里
  // 会让每次 setActiveNodeId 重入整段 effect 再补一次贴底（多余的跳动来源）
  const activeNodeIdRef = useRef<string | null>(null)
  activeNodeIdRef.current = activeNodeId
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [tipPos, setTipPos] = useState<{
    id: string
    tipTop: number
    tipLeft: number
  } | null>(null)
  const bootedKeyRef = useRef<string>("")
  const pinBottomRef = useRef(true)
  const jumpLockUntilRef = useRef(0)
  const dragActiveRef = useRef(false)

  // 传给气泡的全部回调做稳定包装：外部每次渲染（含 HomePage 内联箭头）
  // 都会给新函数引用，不包装则气泡 memo 永远被新引用击穿、整列表重渲染
  const cbRef = useRef({
    onCopy,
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
    onEditIdentity,
    onShowGirlStatus,
    onShowGirlMemory,
    onPickSuggestion,
    onRequestSuggestReplies,
    onRetryImage,
    onQuoteImage,
  })
  cbRef.current = {
    onCopy,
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
    onEditIdentity,
    onShowGirlStatus,
    onShowGirlMemory,
    onPickSuggestion,
    onRequestSuggestReplies,
    onRetryImage,
    onQuoteImage,
  }
  const stableCbs = useMemo(
    () => ({
      onCopy: (id: string, text: string) => cbRef.current.onCopy?.(id, text),
      onEditSend: (id: string, text: string, imageUrls?: string[]) =>
        cbRef.current.onEditSend?.(id, text, imageUrls),
      onSwitchBranch: (id: string, branchIndex: number) =>
        cbRef.current.onSwitchBranch?.(id, branchIndex),
      onContinuePlot: (id: string, choice: string) =>
        cbRef.current.onContinuePlot?.(id, choice),
      onSendChoiceToH3: (id: string, choice: string) =>
        cbRef.current.onSendChoiceToH3?.(id, choice),
      onSendAssistantToH3: (id: string) =>
        cbRef.current.onSendAssistantToH3?.(id),
      onEditChatSend: (id: string, text: string, imageUrls?: string[]) =>
        cbRef.current.onEditChatSend?.(id, text, imageUrls),
      onEditAssistantSend: (id: string, text: string) =>
        cbRef.current.onEditAssistantSend?.(id, text),
      onRegenerateChat: (id: string) => cbRef.current.onRegenerateChat?.(id),
      onUploadEditImages: (files: FileList | File[]) =>
        cbRef.current.onUploadEditImages?.(files) ?? Promise.resolve([]),
      onSpeak: (id: string, text: string, emotion?: string, speaker?: string) =>
        cbRef.current.onSpeak?.(id, text, emotion, speaker),
      onEditIdentity: () => cbRef.current.onEditIdentity?.(),
      onShowGirlStatus: () => cbRef.current.onShowGirlStatus?.(),
      onShowGirlMemory: () => cbRef.current.onShowGirlMemory?.(),
      onPickSuggestion: (text: string) =>
        cbRef.current.onPickSuggestion?.(text),
      onRequestSuggestReplies: (id: string) =>
        cbRef.current.onRequestSuggestReplies?.(id),
      onRetryImage: (messageId: string) =>
        cbRef.current.onRetryImage?.(messageId),
      onQuoteImage: (url: string) => cbRef.current.onQuoteImage?.(url),
    }),
    [],
  )
  /** 贴底补探测的截止时刻：新一批气泡入列会顺延；用户上翻立即失效 */

  // 仅鼠标悬停显示预览；离开即消失（不跟随选中态常驻）
  const tipShowId = dragging ? null : hoverNodeId

  const updateTipPos = useCallback((id: string | null) => {
    if (!id) {
      setTipPos(null)
      return
    }
    const btn = document.querySelector<HTMLElement>(
      `[data-node-dot="${id.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`,
    )
    if (!btn) {
      setTipPos(null)
      return
    }
    const r = btn.getBoundingClientRect()
    // 紧贴圆点右侧，间距尽量小
    const tipLeft = Math.min(window.innerWidth - 132, r.right + 2)
    const tipTop = Math.max(
      8,
      Math.min(window.innerHeight - 36, r.top + r.height / 2),
    )
    setTipPos({ id, tipTop, tipLeft })
  }, [])

  useEffect(() => {
    updateTipPos(tipShowId)
  }, [tipShowId, updateTipPos, dragging, hoverNodeId])

  useEffect(() => {
    if (!tipShowId) return
    const onRelayout = () => updateTipPos(tipShowId)
    window.addEventListener("resize", onRelayout)
    window.addEventListener("scroll", onRelayout, true)
    return () => {
      window.removeEventListener("resize", onRelayout)
      window.removeEventListener("scroll", onRelayout, true)
    }
  }, [tipShowId, updateTipPos])

  const userNodes = useMemo<UserNode[]>(() => {
    const nodes: UserNode[] = []
    let n = 0
    for (const m of messages) {
      if (m.role !== "user") continue
      n += 1
      nodes.push({
        id: m.id,
        index: n,
        preview: previewText(
          m.content || (m.imageUrls?.length ? "附图提问" : ""),
        ),
      })
    }
    return nodes
  }, [messages])

  /** 每条消息的布局信息（连发合并/组尾整组朗读/时间分隔）单次线性预计算——
   *  旧版在 render body 内逐条反查整组，长列表每次渲染都是 O(n²) */
  const messageLayout = useMemo(() => {
    type Layout = {
      compact: boolean
      showTime: boolean
      groupSpeak: { text: string; emotion?: string } | null
    }
    const isGroupMember = (m: ChatBubble | undefined) =>
      !!m &&
      m.role === "assistant" &&
      !m.photoPrompt &&
      !m.narration &&
      !m.peakEvent
    const out = new Map<string, Layout>()
    // 单次扫描：找到每个助手连续组，整组朗读只给组尾算一次
    let i = 0
    while (i < messages.length) {
      const gStart = i
      const tmpl = messages[i].templateId
      // 群聊里主角与辅助的连发各成一组（声纹不同立刻断组），整组朗读不跨说话人
      const spk = messages[i].speaker ?? ""
      if (isGroupMember(messages[i])) {
        while (
          i < messages.length &&
          isGroupMember(messages[i]) &&
          messages[i].templateId === tmpl &&
          (messages[i].speaker ?? "") === spk
        ) {
          i += 1
        }
      } else {
        i += 1
      }
      const gEnd = i - 1 // 组尾（单条组也是它）
      const tailSpeak = buildGroupSpeakText(messages.slice(gStart, gEnd + 1))
      for (let k = gStart; k <= gEnd; k += 1) {
        const message = messages[k]
        const prev = messages[k - 1]
        const compact = k > gStart
        const showTime =
          typeof message.createdAt === "number" &&
          (!prev ||
            typeof prev.createdAt !== "number" ||
            (!compact && message.createdAt - prev.createdAt > TIME_GAP_MS))
        out.set(message.id, {
          compact,
          showTime,
          groupSpeak: k === gEnd ? tailSpeak : null,
        })
      }
    }
    return out
  }, [messages])

  // 结构键：只认回合骨架（role+turnId），不含分支 id / 正文。
  // 切 1/6→2/6 时正文会变，但结构不变，绝不能当「新会话」滚到底。
  const structureKey = useMemo(
    () =>
      messages
        .map((m) => `${m.role}:${m.turnId || m.id}`)
        .join("|"),
    [messages],
  )

  const isStreamingTail = useMemo(() => {
    const last = messages[messages.length - 1]
    return !!(last && last.role === "assistant" && last.pending)
  }, [messages])

  // 回复进行中（生成任务在跑 / 尾部还有转圈气泡）：圆点高亮与滚动几何彻底解耦，
  // 一律钉死在最新提问上——回复引起的任何视口变化都不许触发圆点跳转
  const replyActiveRef = useRef(false)
  replyActiveRef.current = isGenerating || isStreamingTail

  // 分支序号签名：用于布局后回锚
  const branchViewSig = useMemo(
    () =>
      messages
        .map((m) => `${m.turnId || m.id}:${m.branchIndex ?? "-"}`)
        .join("|"),
    [messages],
  )

  /** 分支切换期间冻结视口：锚在被切换的那条气泡上，而不是「当前侧栏焦点」 */
  const branchFreezeRef = useRef<{
    anchorId: string
    anchorOffset: number
    scrollTop: number
    until: number
    /** 续期硬上限：冻结只为分支切换落位服务，绝不无限延长 */
    hardUntil: number
    /** 冻结建立时的消息条数：条数一变（如她的回复分段入列）立即解冻 */
    count: number
    sig: string
  } | null>(null)

  // id → 节点缓存：旧版每次查找都全量 querySelectorAll，滚动一帧对 N 个节点
  // 做 N 次 DOM 全量扫描（O(n²)）+ getBoundingClientRect，是滚动/键盘期卡顿大头
  const msgElMapRef = useRef<Map<string, HTMLElement>>(new Map())
  const registerMsgEl = useCallback((id: string, el: HTMLElement | null) => {
    if (el) msgElMapRef.current.set(id, el)
    else msgElMapRef.current.delete(id)
  }, [])
  const findMsgEl = useCallback((id: string) => {
    return msgElMapRef.current.get(id) ?? null
  }, [])

  const restoreBranchAnchor = useCallback(() => {
    const root = scrollRef.current
    const freeze = branchFreezeRef.current
    if (!root || !freeze) return
    if (Date.now() > freeze.until) {
      branchFreezeRef.current = null
      return
    }
    pinBottomRef.current = false
    const el = findMsgEl(freeze.anchorId)
    if (el) {
      const rootRect = root.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      const currentOffset = elRect.top - rootRect.top
      const next = root.scrollTop + (currentOffset - freeze.anchorOffset)
      const max = Math.max(0, root.scrollHeight - root.clientHeight)
      root.scrollTop = Math.max(0, Math.min(max, next))
    } else {
      const max = Math.max(0, root.scrollHeight - root.clientHeight)
      root.scrollTop = Math.max(0, Math.min(max, freeze.scrollTop))
    }
  }, [findMsgEl])

  // 同一时刻只允许一条滚动缓动在跑：新滚动必须掐断旧动画
  //（两条 rAF 同时写 scrollTop 会来回抖 → 发回消息时"屏幕闪烁"的根源）
  const scrollAnimRafRef = useRef(0)
  const scrollAnimAlignRef = useRef<"center" | "end" | null>(null)
  const scrollContainerToEl = useCallback(
    (el: HTMLElement, behavior: ScrollBehavior, align: "center" | "end") => {
      const root = scrollRef.current
      if (!root) return
      const rootRect = root.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      const current = root.scrollTop
      const elTopInContent = elRect.top - rootRect.top + current
      let nextTop: number
      if (align === "end") {
        nextTop = elTopInContent + el.offsetHeight - root.clientHeight + 12
      } else {
        nextTop = elTopInContent - root.clientHeight * 0.3
      }
      const max = Math.max(0, root.scrollHeight - root.clientHeight)
      nextTop = Math.max(0, Math.min(max, nextTop))
      // 部分 WebView 对 scrollTo({behavior:'smooth'}) 支持不稳，补手动缓动
      if (behavior === "smooth") {
        // 贴底缓动进行中：它本来就每帧追踪移动中的底部，重复的贴底请求直接
        // 空转。多段连发回复时「新气泡入列 + 内容填充 + 高度观察」每段会连发
        // 3~4 次滚动请求，若每次都掐断重启动画（重新取起点、重算时长），画面
        // 就会在上一个落点和新起点之间来回顿挫——手机端来回跳动闪烁的根源
        if (
          scrollAnimRafRef.current &&
          align === "end" &&
          scrollAnimAlignRef.current === "end"
        ) {
          return
        }
        if (scrollAnimRafRef.current) {
          cancelAnimationFrame(scrollAnimRafRef.current)
          scrollAnimRafRef.current = 0
        }
        const start = root.scrollTop
        const delta = nextTop - start
        if (Math.abs(delta) < 1) {
          scrollAnimAlignRef.current = null
          return
        }
        const duration = Math.min(420, Math.max(220, Math.abs(delta) * 0.35))
        const t0 = performance.now()
        const ease = (t: number) => 1 - Math.pow(1 - t, 3)
        scrollAnimAlignRef.current = align
        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / duration)
          // 贴底滚动每帧重算真实底部：动画期间内容还在长高（分段气泡填充/图片加载）
          // 也不会停在过期目标上——那正是"完成后停在半截"的根源
          const goal =
            align === "end"
              ? Math.max(0, root.scrollHeight - root.clientHeight)
              : nextTop
          const desired = start + (goal - start) * ease(p)
          // 贴底跟随只许向下：地址栏伸缩/键盘收弹等外部布局变化可能把视图瞬间
          // 往上顶，动画帧若照写 desired 会把画面再拽回去 → 单调守卫防来回抖
          root.scrollTop =
            align === "end"
              ? Math.max(root.scrollTop, Math.min(desired, goal))
              : desired
          if (p < 1) {
            scrollAnimRafRef.current = requestAnimationFrame(step)
          } else {
            if (align === "end") {
              root.scrollTop = Math.max(0, root.scrollHeight - root.clientHeight)
            }
            scrollAnimRafRef.current = 0
            scrollAnimAlignRef.current = null
          }
        }
        scrollAnimRafRef.current = requestAnimationFrame(step)
        return
      }
      root.scrollTo({ top: nextTop, behavior })
    },
    [],
  )

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "auto") => {
      const root = scrollRef.current
      if (!root) return
      const end = listEndRef.current
      if (end) {
        scrollContainerToEl(end, behavior, "end")
        return
      }
      root.scrollTo({ top: root.scrollHeight, behavior })
    },
    [listEndRef, scrollContainerToEl],
  )

  // 把滚动入口注册给外层逻辑（useHome），全应用只此一套滚动动画
  useEffect(() => {
    if (!scrollApiRef) return
    scrollApiRef.current = scrollToBottom
    return () => {
      scrollApiRef.current = null
    }
  }, [scrollApiRef, scrollToBottom])

  const scrollToMessage = useCallback(
    (id: string, behavior: ScrollBehavior = "smooth") => {
      const el = findMsgEl(id)
      if (!el) {
        // 目标在未渲染的更早窗口里（如图库「定位到原消息」）：
        // 先展开窗口到能看见它，渲染完成后再由 pendingFocus effect 补定位
        const idx = allMessages.findIndex((m) => m.id === id)
        if (idx < 0 || idx >= startIndexRef.current) return false
        pendingFocusIdRef.current = id
        // prevHeight=-1：boot effect 只同步结构键、不做视口补偿（马上要定位过去）
        prependGuardRef.current = { prevHeight: -1, prevTop: 0 }
        setStartIndex(Math.max(0, idx - 10))
        return true
      }
      pinBottomRef.current = false
      jumpLockUntilRef.current = Date.now() + 700
      setActiveNodeId(id)
      scrollContainerToEl(el, behavior, "center")
      el.classList.add("ring-2", "ring-primary/40")
      window.setTimeout(() => {
        el.classList.remove("ring-2", "ring-primary/40")
      }, 900)
      return true
    },
    [findMsgEl, scrollContainerToEl, allMessages],
  )

  // 窗口展开后补定位：目标气泡一挂进 DOM 就滚过去并高亮
  useEffect(() => {
    const id = pendingFocusIdRef.current
    if (!id) return
    const el = findMsgEl(id)
    if (!el) return
    pendingFocusIdRef.current = null
    scrollToMessage(id, "auto")
  }, [messages, findMsgEl, scrollToMessage])

  const jumpToNodeIndex = useCallback(
    (idx: number, behavior: ScrollBehavior = "smooth") => {
      if (!userNodes.length) return
      const clamped = Math.max(0, Math.min(userNodes.length - 1, idx))
      const node = userNodes[clamped]
      if (!node) return
      scrollToMessage(node.id, behavior)
    },
    [userNodes, scrollToMessage],
  )

  // 把「定位到某条消息」入口注册给外层（图库「定位到原消息」用）
  useEffect(() => {
    if (!messageFocusRef) return
    messageFocusRef.current = scrollToMessage
    return () => {
      messageFocusRef.current = null
    }
  }, [messageFocusRef, scrollToMessage])

  const handleSwitchBranch = useCallback(
    (turnId: string, branchIndex: number) => {
      if (!onSwitchBranch) return
      const root = scrollRef.current
      // 锚在本回合用户气泡：分支控件就在这里，切换后应原位不动
      const anchorId = `${turnId}-u`
      // H3 气泡 id 是 `${turnId}-u`；聊天分支的 turnId 就是消息 id 本身，兜底直查
      const el =
        findMsgEl(anchorId) || findMsgEl(`${turnId}-a`) || findMsgEl(turnId)
      const scrollTop = root?.scrollTop ?? 0
      let anchorOffset = 0
      if (root && el) {
        const rootRect = root.getBoundingClientRect()
        const elRect = el.getBoundingClientRect()
        anchorOffset = elRect.top - rootRect.top
      }
      pinBottomRef.current = false
      jumpLockUntilRef.current = Date.now() + 1500
      const now = Date.now()
      branchFreezeRef.current = {
        anchorId: el ? (el.dataset.msgId || anchorId) : anchorId,
        anchorOffset,
        scrollTop,
        until: now + 1500,
        hardUntil: now + 2600,
        count: messages.length,
        sig: branchViewSig,
      }
      onSwitchBranch(turnId, branchIndex)
    },
    [onSwitchBranch, findMsgEl, branchViewSig, messages.length],
  )

  useEffect(() => {
    if (!messages.length) {
      bootedKeyRef.current = ""
      setActiveNodeId(null)
      branchFreezeRef.current = null
      return
    }
    // 展开窗口把更早消息插进头部：结构键必然变化，但绝不是「换了会话」——
    // 同步结构键后按高度差把 scrollTop 补回去，用户眼前的画面保持不动
    const prependGuard = prependGuardRef.current
    if (prependGuard) {
      prependGuardRef.current = null
      bootedKeyRef.current = structureKey
      const root = scrollRef.current
      // prevHeight<0 = 为定位窗口外消息而展开：不做视口补偿，交给补定位滚动
      if (root && prependGuard.prevHeight >= 0) {
        root.scrollTop =
          prependGuard.prevTop + (root.scrollHeight - prependGuard.prevHeight)
      }
      return
    }
    const lastUser = [...messages].reverse().find((m) => m.role === "user")
    const freezing =
      !!branchFreezeRef.current && Date.now() <= branchFreezeRef.current.until

    // 分支切换冻结期：禁止任何自动贴底 / 跟滚
    if (freezing) {
      pinBottomRef.current = false
      restoreBranchAnchor()
      return
    }

    if (bootedKeyRef.current !== structureKey) {
      const prev = bootedKeyRef.current
      const isFirstBoot = prev === ""
      const prevCount = prev ? prev.split("|").length : 0
      const nextCount = structureKey.split("|").length
      bootedKeyRef.current = structureKey
      // 首条消息都换了 = 整列表被替换（切会话/云端并档），按首屏对待贴底
      const replaced =
        !isFirstBoot &&
        structureKey.split("|", 1)[0] !== prev.split("|", 1)[0]
      const grew = nextCount > prevCount
      // 新增里含用户自己的消息（发送/编辑再发/H3 新回合）才值得把上翻用户拽回底部；
      // 她的回复分段、主动消息只在用户本来就贴底时跟随——旧版任何条数变化都强制
      // pinBottom=true 拽底，上翻回看历史的用户每来一段就被拽一次，来回跳动
      const addedHasUser =
        grew && messages.slice(prevCount).some((m) => m.role === "user")

      if (
        isFirstBoot ||
        replaced ||
        (grew && (pinBottomRef.current || addedHasUser))
      ) {
        pinBottomRef.current = true
        // 贴底期间高亮恒为最后一个提问：她的分段回复逐条入列时，
        // 圆点始终钉在最新位置，不交给几何判定（否则本轮提问被顶出
        // 视口焦点线后高亮会跳回旧提问，回复完又跳回来，来回闪烁）
        if (lastUser) setActiveNodeId(lastUser.id)
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (
              branchFreezeRef.current &&
              Date.now() <= branchFreezeRef.current.until
            ) {
              return
            }
            scrollToBottom("auto")
            // 高亮圆点交给 onScroll 的焦点线统一判定：这里强制指向最后一条提问
            // 会让导轨在回复期反复重采样换位（圆点乱跳的观感来源之一）
          })
        })
        // 后续内容长高的贴底统一交给 ResizeObserver 单写者：旧版这里挂
        // 120~1000ms 四个硬 snap，和 RO、缓动在不同时刻抢写 scrollTop，
        // 画面就上下跳
      } else if (lastUser && (!activeNodeIdRef.current || replyActiveRef.current)) {
        // 回复进行中入列的新气泡（她的分段/照片投递）：高亮强制回最新提问
        setActiveNodeId(lastUser.id)
      }
      return
    }

    // 结构未变但内容有变：不在此跟滚——回复填充引起的高度变化统一由
    // ResizeObserver 单写者贴底，避免 effect 与 RO 在同一帧前后抢写
    // scrollTop 造成跳动
    if (lastUser && (!activeNodeIdRef.current || replyActiveRef.current)) {
      setActiveNodeId(lastUser.id)
    }
  }, [
    messages,
    structureKey,
    branchViewSig,
    isStreamingTail,
    scrollToBottom,
    restoreBranchAnchor,
  ])

  // 分支切换后同步回锚；内容高度异步变化时再补两帧
  useLayoutEffect(() => {
    const freeze = branchFreezeRef.current
    if (!freeze) return
    // 消息条数变了 = 有新气泡入列/删除（她的回复分段落地、照片投递等）：
    // 分支回锚立即让位解冻。旧版只看签名——回复每入列一段签名就变一次，
    // 冻结被反复续期 1200ms，整场回复期间视口被一遍遍拽回旧锚点位置，
    // 和发送滚底/RO 贴底抢写 scrollTop → 「回复时自动跳回上一个定位点 + 上下跳动」
    if (messages.length !== freeze.count) {
      branchFreezeRef.current = null
      return
    }
    if (freeze.sig === branchViewSig && Date.now() > freeze.until) {
      branchFreezeRef.current = null
      return
    }
    // sig 已变 = 本次切换已落到新分支；续期不得越过硬上限
    if (freeze.sig !== branchViewSig) {
      freeze.sig = branchViewSig
      freeze.until = Math.min(Date.now() + 1200, freeze.hardUntil)
      jumpLockUntilRef.current = freeze.until
    }
    restoreBranchAnchor()
    requestAnimationFrame(() => {
      restoreBranchAnchor()
      requestAnimationFrame(() => restoreBranchAnchor())
    })
  }, [branchViewSig, messages, restoreBranchAnchor])

  // 分支切换后若气泡内图片/表格改变高度，继续钉住锚点；
  // 贴底状态下内容长高（完成填充/图片加载）也立即重新钉回底部
  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const onResize = () => {
      if (
        branchFreezeRef.current &&
        Date.now() <= branchFreezeRef.current.until
      ) {
        restoreBranchAnchor()
        return
      }
      // 缓动动画在跑时不插手（动画自己每帧追踪底部）；
      // 用户已经贴底才跟随长高，往上翻阅时绝不拽回
      if (
        pinBottomRef.current &&
        !dragActiveRef.current &&
        !scrollAnimRafRef.current &&
        Date.now() > jumpLockUntilRef.current
      ) {
        const max = Math.max(0, root.scrollHeight - root.clientHeight)
        const dist = max - root.scrollTop
        if (dist <= 2) return
        // 生成期一律瞬时贴底、不做缓动：一条回复输出完成后画面立即静止定住，
        // 下一条内容长高时才再次跟随——已完成的回复不会被任何动画拽动
        root.scrollTop = max
      }
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(root)
    // 只观察一个内容容器：任何气泡长高都会改变它的高度。
    // 旧版逐条观察消息（几百条 = 几百个观察点，随对话无限增长），
    // 是长时间对话内存/CPU 持续偏高的来源之一
    if (contentWrapRef.current) ro.observe(contentWrapRef.current)
    return () => ro.disconnect()
  }, [messages.length, restoreBranchAnchor])

  useEffect(() => {
    const root = scrollRef.current
    if (!root || !messages.length) return

    const onScroll = () => {
      const maxScroll = Math.max(0, root.scrollHeight - root.clientHeight)
      const distBottom = maxScroll - root.scrollTop
      const freezing =
        !!branchFreezeRef.current && Date.now() <= branchFreezeRef.current.until
      if (freezing) {
        pinBottomRef.current = false
        return
      }
      // 程序自己的贴底缓动进行中时不改判 pin：动画半路上 distBottom 必然 ≥96，
      // 若在这里把 pin 判死，回复长高后就没人再跟随 → 手机端"界面不上移、
      // 新回复卡在屏幕外"的根源
      if (
        !dragActiveRef.current &&
        !scrollAnimRafRef.current &&
        Date.now() > jumpLockUntilRef.current
      ) {
        pinBottomRef.current = distBottom < 96
      }
      if (Date.now() < jumpLockUntilRef.current || dragActiveRef.current) return

      // 贴底跟随中（含贴底缓动进行中）或回复进行中：高亮恒为最后一个提问，
      // 不按屏幕焦点线做几何就近判定——分段回复逐条把本轮提问往上顶时，
      // 几何判定会在新旧提问间来回切换，圆点干扰跳动就是这么来的。
      // 回复期间即使用户上翻，圆点也钉在最新位置不跟几何走
      if (pinBottomRef.current || replyActiveRef.current) {
        const last = userNodes[userNodes.length - 1]
        if (last)
          setActiveNodeId((prev) => (prev === last.id ? prev : last.id))
        return
      }

      const rootRect = root.getBoundingClientRect()
      const focusY = rootRect.top + rootRect.height * 0.32
      let bestId: string | null = null
      let bestDist = Number.POSITIVE_INFINITY
      for (const node of userNodes) {
        const el = findMsgEl(node.id)
        if (!el) continue
        const r = el.getBoundingClientRect()
        const mid = (r.top + r.bottom) / 2
        const d = Math.abs(mid - focusY)
        if (d < bestDist) {
          bestDist = d
          bestId = node.id
        }
      }
      if (bestId) setActiveNodeId((prev) => (prev === bestId ? prev : bestId))
    }

    root.addEventListener("scroll", onScroll, { passive: true })
    onScroll()
    return () => root.removeEventListener("scroll", onScroll)
  }, [messages.length, userNodes, findMsgEl])

  const activeIndex = useMemo(() => {
    if (!userNodes.length) return -1
    if (!activeNodeId) return userNodes.length - 1
    const i = userNodes.findIndex((n) => n.id === activeNodeId)
    return i >= 0 ? i : userNodes.length - 1
  }, [activeNodeId, userNodes])

  /** 导轨上实际渲染的圆点：超过上限时均匀抽样，当前激活节点强制保留 */
  const visibleRailNodes = useMemo(() => {
    if (userNodes.length <= MAX_RAIL_DOTS) return userNodes
    const picked = new Set<number>()
    const step = (userNodes.length - 1) / (MAX_RAIL_DOTS - 1)
    for (let i = 0; i < MAX_RAIL_DOTS; i += 1) {
      picked.add(Math.round(i * step))
    }
    if (activeIndex >= 0) picked.add(activeIndex)
    return [...picked]
      .sort((a, b) => a - b)
      .map((i) => userNodes[i])
      .filter((n): n is UserNode => !!n)
  }, [userNodes, activeIndex])

  const indexFromPointerY = useCallback(
    (clientY: number) => {
      const track = railTrackRef.current
      if (!track || !userNodes.length) return 0
      const rect = track.getBoundingClientRect()
      if (rect.height <= 0) return 0
      const ratio = (clientY - rect.top) / rect.height
      const idx = Math.round(ratio * (userNodes.length - 1))
      return Math.max(0, Math.min(userNodes.length - 1, idx))
    },
    [userNodes.length],
  )

  const railDragRef = useRef<{
    pointerId: number
    startY: number
    lastIdx: number
    moved: boolean
  } | null>(null)

  const onRailPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!userNodes.length) return
    // 只响应主指针（鼠标左键 / 触摸）
    if (e.button != null && e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const target = e.currentTarget
    const startIdx = indexFromPointerY(e.clientY)
    railDragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      lastIdx: startIdx,
      moved: false,
    }
    dragActiveRef.current = false
    setDragging(false)
    try {
      target.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }

    const onMove = (ev: PointerEvent) => {
      const st = railDragRef.current
      if (!st || ev.pointerId !== st.pointerId) return
      const dy = Math.abs(ev.clientY - st.startY)
      if (!st.moved && dy < 5) return
      if (!st.moved) {
        st.moved = true
        dragActiveRef.current = true
        setDragging(true)
      }
      const idx = indexFromPointerY(ev.clientY)
      if (idx === st.lastIdx) return
      st.lastIdx = idx
      // 拖拽过程用 auto，跟手；松手再补一次 smooth 落点
      jumpToNodeIndex(idx, "auto")
    }

    const onUp = (ev: PointerEvent) => {
      const st = railDragRef.current
      if (!st || ev.pointerId !== st.pointerId) return
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      try {
        target.releasePointerCapture(ev.pointerId)
      } catch {
        /* ignore */
      }
      railDragRef.current = null
      dragActiveRef.current = false
      setDragging(false)
      // 只有真正拖动过导轨才跳转。旧版轻点空白轨条（几乎没移动）也会按比例
      // 传送到某个提问：手机端拇指搭到/蹭到左缘 24px 轨条，画面就在回复期
      // 「自动」跳到旧圆点位置——点圆点本身（独立 handler）与拖动导轨不受影响
      if (st.moved) {
        jumpToNodeIndex(indexFromPointerY(ev.clientY), "smooth")
        jumpLockUntilRef.current = Date.now() + 800
      }
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  const onDotPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    nodeId: string,
    nodeIndexZeroBased: number,
  ) => {
    if (!userNodes.length) return
    if (e.button != null && e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const startY = e.clientY
    let moved = false
    let lastIdx = nodeIndexZeroBased
    const pointerId = e.pointerId
    const btn = e.currentTarget
    try {
      btn.setPointerCapture(pointerId)
    } catch {
      /* ignore */
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (!moved && Math.abs(ev.clientY - startY) < 5) return
      if (!moved) {
        moved = true
        dragActiveRef.current = true
        setDragging(true)
      }
      const idx = indexFromPointerY(ev.clientY)
      if (idx === lastIdx) return
      lastIdx = idx
      jumpToNodeIndex(idx, "auto")
    }

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      try {
        btn.releasePointerCapture(pointerId)
      } catch {
        /* ignore */
      }
      dragActiveRef.current = false
      setDragging(false)
      if (!moved) {
        // 纯点击圆点：平滑滚到对应提问
        scrollToMessage(nodeId, "smooth")
      } else {
        jumpToNodeIndex(indexFromPointerY(ev.clientY), "smooth")
      }
      jumpLockUntilRef.current = Date.now() + 800
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  if (messages.length === 0) {
    return (
      <div
        ref={scrollRef}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
      >
        <ChatEmptyState
          examples={examples}
          onPick={onPickExample}
          modeHint={modeHint}
          title={emptyTitle}
          body={emptyBody}
        />
      </div>
    )
  }

  return (
    <div className="relative flex min-h-0 flex-1">
      {userNodes.length > 0 ? (
        <aside
          className="absolute left-0 top-0 z-20 flex h-full w-6 flex-col items-center py-2 sm:w-7"
          aria-label="对话节点筛选"
        >
          <button
            type="button"
            aria-label="上一个提问"
            title="上一个提问"
            disabled={activeIndex <= 0}
            onClick={() => jumpToNodeIndex(activeIndex - 1)}
            className="mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-border/80 bg-card/90 text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary disabled:opacity-30"
          >
            <ChevronUp className="h-3 w-3" />
          </button>

          <div
            ref={railTrackRef}
            className={cn(
              "relative flex min-h-0 w-full flex-1 touch-none flex-col items-center px-1 py-2",
              dragging ? "cursor-grabbing" : "cursor-grab",
            )}
            onPointerDown={onRailPointerDown}
            role="slider"
            aria-valuemin={1}
            aria-valuemax={userNodes.length}
            aria-valuenow={activeIndex + 1}
            aria-label="拖动筛选历史提问"
            title="点圆点或上下拖动，跳转提问"
          >
            <div
              aria-hidden
              className="absolute bottom-3 left-1/2 top-3 w-px -translate-x-1/2 bg-border"
            />
            <div className="relative z-10 flex h-full w-full flex-col items-center justify-between overflow-hidden">
              {visibleRailNodes.map((node) => {
                const active = node.id === activeNodeId
                return (
                  <div
                    key={node.id}
                    className="relative flex w-full justify-center py-0.5"
                  >
                    <button
                      type="button"
                      data-node-dot={node.id}
                      title={`#${node.index} ${node.preview}（可拖拽切换）`}
                      aria-label={`跳到第 ${node.index} 个提问`}
                      aria-current={active ? "true" : undefined}
                      onMouseEnter={() => {
                        if (dragging) return
                        setHoverNodeId(node.id)
                        updateTipPos(node.id)
                      }}
                      onMouseLeave={() => {
                        setHoverNodeId(null)
                        updateTipPos(null)
                      }}
                      onPointerDown={(ev) =>
                        onDotPointerDown(ev, node.id, node.index - 1)
                      }
                      onClick={(ev) => {
                        // 实际跳转在 pointerup 处理，这里只阻止冒泡
                        ev.preventDefault()
                        ev.stopPropagation()
                      }}
                      className={cn(
                        "relative z-10 h-2.5 w-2.5 rounded-full border-2 transition focus-visible:shadow-[var(--focus-ring)] sm:h-3 sm:w-3",
                        active
                          ? "scale-125 border-primary bg-primary shadow-sm"
                          : "border-border bg-card hover:border-primary/60 hover:bg-primary/35",
                        dragging && "cursor-grabbing",
                      )}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          <button
            type="button"
            aria-label="下一个提问"
            title="下一个提问"
            disabled={activeIndex < 0 || activeIndex >= userNodes.length - 1}
            onClick={() => jumpToNodeIndex(activeIndex + 1)}
            className="mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-border/80 bg-card/90 text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary disabled:opacity-30"
          >
            <ChevronDown className="h-3 w-3" />
          </button>

          <button
            type="button"
            aria-label="回到最新对话"
            title="回到最新"
            onClick={() => {
              pinBottomRef.current = true
              jumpLockUntilRef.current = Date.now() + 500
              scrollToBottom("smooth")
              const last = userNodes[userNodes.length - 1]
              if (last) setActiveNodeId(last.id)
            }}
            className="mt-1 rounded-full border border-primary/30 bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary shadow-sm transition hover:bg-primary/15"
          >
            最新
          </button>
        </aside>
      ) : null}

      <div
        ref={scrollRef}
        className={cn(
          "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] [overflow-anchor:none]",
          userNodes.length > 0 ? "pl-6 sm:pl-7" : "",
        )}
      >
        <div
          ref={contentWrapRef}
          className="flex min-w-0 max-w-full flex-col gap-3.5 py-4"
        >
          {hiddenCount > 0 ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={loadEarlier}
                className="rounded-full border border-border/70 bg-secondary/50 px-3 py-1 text-xs text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary"
              >
                查看更早的消息（还有 {hiddenCount} 条）
              </button>
            </div>
          ) : null}
          {messages.map((message) => {
            // 布局信息全部来自单次预计算（旧版此处逐条反查整组 = O(n²)）
            const layout = messageLayout.get(message.id)
            const compact = layout?.compact ?? false
            const showTime = layout?.showTime ?? false
            const groupSpeak = layout?.groupSpeak ?? null
            return (
            <Fragment key={message.id}>
            {showTime && typeof message.createdAt === "number" ? (
              <div className="flex justify-center">
                <span className="rounded-full bg-secondary/50 px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground/80">
                  {formatMsgTime(message.createdAt)}
                </span>
              </div>
            ) : null}
            {message.photoPrompt ? (
              <div
                data-msg-id={message.id}
                ref={(el) => registerMsgEl(message.id, el)}
                className="msg-row min-w-0 max-w-full scroll-mt-8 [overflow-anchor:none]"
              >
                <div className="max-w-[92%] rounded-2xl border border-dashed border-primary/40 bg-secondary/40 px-3 py-2 shadow-sm sm:max-w-[85%]">
                  <p className="flex items-center gap-1 text-[11px] font-medium text-primary">
                    <Sparkles className="h-3 w-3" />
                    临时展示 · 不进她的记忆、不朗读
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                    {message.content}
                  </p>
                </div>
              </div>
            ) : (
            <div
              data-msg-id={message.id}
              data-msg-role={message.role}
              ref={(el) => registerMsgEl(message.id, el)}
              className={cn(
                "msg-row min-w-0 max-w-full scroll-mt-8 rounded-[1.35rem] ring-offset-2 ring-offset-background [overflow-anchor:none]",
                compact && "-mt-2",
              )}
            >
              <ChatBubbleCard
                compact={compact}
                message={message}
                copiedId={copiedId}
                onCopy={stableCbs.onCopy}
                isGenerating={isGenerating}
                genPhase={message.pending ? genPhase : ""}
                isUploading={isUploading}
                onEditSend={onEditSend ? stableCbs.onEditSend : undefined}
                onSwitchBranch={onSwitchBranch ? handleSwitchBranch : undefined}
                onContinuePlot={onContinuePlot ? stableCbs.onContinuePlot : undefined}
                onSendChoiceToH3={onSendChoiceToH3 ? stableCbs.onSendChoiceToH3 : undefined}
                onSendAssistantToH3={onSendAssistantToH3 ? stableCbs.onSendAssistantToH3 : undefined}
                onEditChatSend={onEditChatSend ? stableCbs.onEditChatSend : undefined}
                onEditAssistantSend={onEditAssistantSend ? stableCbs.onEditAssistantSend : undefined}
                onRegenerateChat={onRegenerateChat ? stableCbs.onRegenerateChat : undefined}
                onUploadEditImages={onUploadEditImages ? stableCbs.onUploadEditImages : undefined}
                onSpeak={onSpeak ? stableCbs.onSpeak : undefined}
                groupSpeak={groupSpeak}
                onStopSpeak={onStopSpeak}
                speakingId={speakingId}
                onEditIdentity={onEditIdentity ? stableCbs.onEditIdentity : undefined}
                onShowStatus={onShowGirlStatus ? stableCbs.onShowGirlStatus : undefined}
                onShowMemory={onShowGirlMemory ? stableCbs.onShowGirlMemory : undefined}
                onPickSuggestion={
                  onPickSuggestion ? stableCbs.onPickSuggestion : undefined
                }
                onRequestSuggestReplies={
                  onRequestSuggestReplies
                    ? stableCbs.onRequestSuggestReplies
                    : undefined
                }
                suggestRepliesBusy={suggestRepliesBusy}
                onRetryImage={onRetryImage ? stableCbs.onRetryImage : undefined}
                onQuoteImage={onQuoteImage ? stableCbs.onQuoteImage : undefined}
                ttsBusy={ttsBusy}
              />
            </div>
            )}
            </Fragment>
            )
          })}
          <div ref={listEndRef} className="h-1 w-full shrink-0" />
        </div>
      </div>

      {/* 圆点预览：fixed 小浮层，避免被侧栏 overflow 裁成竖条 */}
      {tipPos && tipShowId === tipPos.id
        ? (() => {
            const node = userNodes.find((n) => n.id === tipPos.id)
            if (!node) return null
            return (
              <div
                className="pointer-events-none fixed z-[80] hidden -translate-y-1/2 sm:block"
                style={{ top: tipPos.tipTop, left: tipPos.tipLeft }}
              >
                <div className="w-28 max-w-[7rem] rounded-md border border-border/70 bg-card/95 px-1.5 py-1 shadow-sm backdrop-blur-sm">
                  <p className="truncate font-mono text-xs leading-none text-primary">
                    #{node.index}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground/80">
                    {node.preview}
                  </p>
                </div>
              </div>
            )
          })()
        : null}
    </div>
  )
}
