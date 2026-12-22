import { useEffect, useState } from "react"
import { BrainCircuit, Camera, CheckCircle2, Clapperboard, CloudUpload, Eye, EyeOff, Globe, Heart, KeyRound, Loader2, Save, ScrollText, ShieldAlert, XCircle } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { APP_VERSION, CHANGELOG } from "@/lib/changelog"
import {
  VIDEO_RETURN_MODELS,
  VIDEO_RATIO_OPTIONS,
  VIDEO_DURATION_OPTIONS,
  VIDEO_RESOLUTION_OPTIONS,
  isWan22PointsModel,
  type ApiRoute,
} from "@/lib/videoReturn"
import {
  KREA2_DEFAULTS,
  PHOTO_ENGINE_OPTIONS,
  QWEN_APP_MODE_OPTIONS,
  QWEN_DEFAULT_LORAS,
  QWEN_EDIT_DEFAULTS,
  QWEN_LORA_SUGGESTIONS,
  QWEN_MAX_LORA_SLOTS,
  RHG_CSM_KEY_PORTAL_URL,
  RHG_ENT_KEY_PORTAL_URL,
  // WAN30_RATIO_OPTIONS 仍被 Qwen 改图 / Krea2 的画幅选项复用（与万相视频参数无关）
  WAN30_RATIO_OPTIONS,
  normalizeLoraSlots,
  type PhotoEngineId,
  type QwenAppMode,
  type RhgLoraSlot,
} from "@/lib/rhGlobal"

type SettingsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: () => Promise<void> | void
  saving?: boolean
  saveMessage?: string
  needsLogin?: boolean
  onLogin?: () => void
  cloudSynced?: boolean
  /** 女友主动找话题开关（仅女友聊天生效） */
  girlfriendProactive?: boolean
  onGirlfriendProactiveChange?: (next: boolean) => void
  /** NSFW 放开开关（默认关；开后 /image /photo 提示词使用放开规则） */
  nsfwEnabled?: boolean
  onNsfwEnabledChange?: (next: boolean) => void
  /** AI 自动拍照开关（默认关；开后她在女友聊天里提到【图片】会自动拍照发给你） */
  autoPhoto?: boolean
  onAutoPhotoChange?: (next: boolean) => void
  /** 视频生成开关（默认关；开后聊天里才能用 /video 命令，费用远高于图片） */
  videoEnabled?: boolean
  onVideoEnabledChange?: (next: boolean) => void
  /** /video 详细参数：模型 / 画幅 / 时长 / 分辨率 */
  videoModel?: string
  videoRatio?: string
  videoDuration?: string
  videoResolution?: string
  onVideoParamsChange?: (patch: {
    videoModel?: string
    videoRatio?: string
    videoDuration?: string
    videoResolution?: string
  }) => void
  /** 自动推理开关（默认关）：她回复完替用户想好下一步 */
  autoReasonEnabled?: boolean
  onAutoReasonEnabledChange?: (next: boolean) => void
  /** 自动推理模式：choices=候选回复点选；auto=AI 自动替用户回复 */
  autoReasonMode?: "choices" | "auto"
  onAutoReasonModeChange?: (mode: "choices" | "auto") => void
  /** 一键上传本机内容到账号：跨设备跨浏览器同步聊天记录与参考图 */
  uploadingContent?: boolean
  uploadContentMessage?: string
  onUploadContent?: () => Promise<void> | void
  /** ── 生成路线（国内 / 海外）与 RunningHub 海外版两把 Key ── */
  /** 统一路线开关，图片与视频共用：国内扣本站登录账号额度，海外扣你自己海外账号额度 */
  apiRoute?: ApiRoute
  onApiRouteChange?: (route: ApiRoute) => void
  /** 企业级共享 Key：海外路线下的标准模型（万相3.0 / Seedance 视频 / 豆包改图） */
  rhGlobalEntKey?: string
  onRhGlobalEntKeyChange?: (key: string) => void
  /** 消费级会员 Key：海外路线下的 AI 应用（Qwen 改图 / Krea2 文生图） */
  rhGlobalCsmKey?: string
  onRhGlobalCsmKeyChange?: (key: string) => void
  onRhGlobalKeyVerify?: (
    kind: "ent" | "csm",
  ) => Promise<{ ok: boolean; message: string }>
  photoEngine?: PhotoEngineId
  onPhotoEngineChange?: (engine: PhotoEngineId) => void
  qwenAspectRatio?: string
  qwenMegapixels?: string
  qwenRefResolution?: string
  qwenLoras?: RhgLoraSlot[]
  /** Qwen 改图应用档位：fast=高速档（缺省）/ quality=质量档 */
  qwenAppMode?: QwenAppMode
  kreaAspectRatio?: string
  onOverseasImageParamsChange?: (patch: {
    qwenAspectRatio?: string
    qwenMegapixels?: string
    qwenRefResolution?: string
    qwenLoras?: RhgLoraSlot[]
    qwenAppMode?: QwenAppMode
    kreaAspectRatio?: string
  }) => void
}

/** 单个 Key 输入框：粘贴即保存、可显隐、可验证、可清空 */
function RhKeyField(props: {
  label: string
  hint: string
  value: string
  onChange: (v: string) => void
  onVerify: () => Promise<{ ok: boolean; message: string }>
  portalUrl: string
  portalText: string
}) {
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">{props.label}</span>
        <button
          type="button"
          disabled={!props.value || busy}
          onClick={() => {
            setBusy(true)
            setResult(null)
            void props
              .onVerify()
              .then((r) => setResult(r))
              .finally(() => setBusy(false))
          }}
          className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary transition hover:bg-primary/20 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />}
          验证 Key
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type={show ? "text" : "password"}
          value={props.value}
          autoComplete="off"
          spellCheck={false}
          placeholder="粘贴你的 API Key"
          onChange={(e) => {
            props.onChange(e.target.value.trim())
            setResult(null)
          }}
          className="min-w-0 flex-1 rounded-xl border border-border bg-background/70 px-2.5 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <button
          type="button"
          title={show ? "隐藏" : "显示"}
          onClick={() => setShow(!show)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:text-primary"
        >
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] leading-relaxed text-muted-foreground">{props.hint}</p>
        <a
          href={props.portalUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-[10px] text-primary underline underline-offset-2"
        >
          {props.portalText}
        </a>
      </div>
      {result ? (
        <p
          className={cn(
            "flex items-center gap-1 text-[10px]",
            result.ok ? "text-primary" : "text-destructive",
          )}
        >
          {result.ok ? (
            <CheckCircle2 className="h-3 w-3 shrink-0" />
          ) : (
            <XCircle className="h-3 w-3 shrink-0" />
          )}
          {result.message}
        </p>
      ) : null}
    </div>
  )
}

/** Qwen 改图的 3 个 LoRA 槽：名称（给应用内候选，也可粘贴全名）+ 强度 0~1 */
function QwenLoraFields(props: {
  loras: RhgLoraSlot[]
  onChange: (next: RhgLoraSlot[]) => void
}) {
  const update = (idx: number, patch: Partial<RhgLoraSlot>) => {
    const next = props.loras.map((l, i) =>
      i === idx
        ? {
            name: patch.name !== undefined ? patch.name : l.name,
            strength:
              patch.strength !== undefined
                ? Math.min(1, Math.max(0, patch.strength))
                : l.strength,
          }
        : l,
    )
    props.onChange(next)
  }
  return (
    <div className="mt-2 space-y-2 rounded-xl border border-border bg-background/40 p-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-foreground">LoRA（最多 3 个）</span>
        <span className="text-[10px] text-muted-foreground">名称留空 = 不用；强度 0 也等于关闭</span>
      </div>
      {Array.from({ length: QWEN_MAX_LORA_SLOTS }, (_, i) => {
        const slot = props.loras[i] ?? { name: "", strength: 0 }
        const listId = `qwen-lora-list-${i}`
        return (
          <div key={i} className="flex items-center gap-1.5">
            <span className="w-6 shrink-0 text-[10px] text-muted-foreground">#{i + 1}</span>
            <input
              list={listId}
              value={slot.name}
              spellCheck={false}
              placeholder="选或粘贴 LoRA 文件名"
              onChange={(e) => update(i, { name: e.target.value.trim() })}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background/70 px-2 py-1 text-[11px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <datalist id={listId}>
              {QWEN_LORA_SUGGESTIONS.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={slot.strength}
              disabled={!slot.name}
              onChange={(e) => update(i, { strength: Number(e.target.value) })}
              className="h-1 w-20 shrink-0 cursor-pointer accent-primary disabled:opacity-40"
            />
            <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
              {slot.strength.toFixed(2)}
            </span>
          </div>
        )
      })}
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        默认第 1 槽为 NSFW 改图 LoRA、强度 0.8，其余关闭；没列出的 LoRA 直接粘贴完整文件名也可以
      </p>
    </div>
  )
}

export function SettingsDialog({
  open,
  onOpenChange,
  onSave,
  saving = false,
  saveMessage = "",
  needsLogin = false,
  onLogin,
  cloudSynced = false,
  girlfriendProactive = false,
  onGirlfriendProactiveChange,
  nsfwEnabled = false,
  onNsfwEnabledChange,
  autoPhoto = false,
  onAutoPhotoChange,
  videoEnabled = false,
  onVideoEnabledChange,
  videoModel = "",
  videoRatio = "",
  videoDuration = "",
  videoResolution = "",
  onVideoParamsChange,
  autoReasonEnabled = false,
  onAutoReasonEnabledChange,
  autoReasonMode = "choices",
  onAutoReasonModeChange,
  uploadingContent = false,
  uploadContentMessage = "",
  onUploadContent,
  apiRoute = "platform",
  onApiRouteChange,
  rhGlobalEntKey = "",
  onRhGlobalEntKeyChange,
  rhGlobalCsmKey = "",
  onRhGlobalCsmKeyChange,
  onRhGlobalKeyVerify,
  photoEngine = "dola",
  onPhotoEngineChange,
  qwenAspectRatio = QWEN_EDIT_DEFAULTS.aspectRatio,
  qwenMegapixels = QWEN_EDIT_DEFAULTS.megapixels,
  qwenRefResolution = QWEN_EDIT_DEFAULTS.refResolution,
  qwenLoras,
  qwenAppMode = "fast",
  kreaAspectRatio = KREA2_DEFAULTS.aspectRatio,
  onOverseasImageParamsChange,
}: SettingsDialogProps) {
  const [localMsg, setLocalMsg] = useState("")
  const wan22Points = isWan22PointsModel(videoModel)
  // 更新日志区块：默认收起；展开后分「简略版 / 详细版」两个页签
  const [logOpen, setLogOpen] = useState(false)
  const [logTab, setLogTab] = useState<"brief" | "detail">("brief")
  const latestLog = CHANGELOG[0]

  useEffect(() => {
    if (!open) {
      setLocalMsg("")
      setLogOpen(false)
      setLogTab("brief")
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-0.75rem)] max-w-md overflow-x-hidden overflow-y-auto border-border bg-card text-foreground sm:w-[calc(100%-3rem)] sm:rounded-3xl">
        <DialogHeader className="min-w-0 text-left">
          <DialogTitle className="title-ink-solid !inline-flex text-lg">
            设置
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {cloudSynced
              ? "这些设置已绑定当前登录账号，换设备登录后自动同步。"
              : "登录后可跨设备同步；未登录时仅保存在本机。"}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-3">
          {needsLogin ? (
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-foreground">
              请先登录后再保存到账号
              {onLogin ? (
                <button
                  type="button"
                  onClick={onLogin}
                  className="ml-2 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground"
                >
                  去登录
                </button>
              ) : null}
            </div>
          ) : null}

          {onGirlfriendProactiveChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <Heart
                    className={
                      girlfriendProactive
                        ? "mt-0.5 h-4 w-4 shrink-0 fill-primary text-primary"
                        : "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      她会主动找你
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      开着时，她的好感与依赖越高就越频繁主动来找你说话：都满值时 20~30 秒一条，只有一项高时几分钟一条，两项都低就安静等你先开口（仅页面开着时生效，每条按普通聊天计费）
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={girlfriendProactive}
                  aria-label="她会主动找你"
                  onClick={() => onGirlfriendProactiveChange(!girlfriendProactive)}
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition",
                    girlfriendProactive
                      ? "bg-primary"
                      : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all",
                      girlfriendProactive ? "left-[1.375rem]" : "left-0.5",
                    )}
                  />
                </button>
              </div>
            </div>
          ) : null}

          {onNsfwEnabledChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <ShieldAlert
                    className={
                      nsfwEnabled
                        ? "mt-0.5 h-4 w-4 shrink-0 text-primary"
                        : "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      NSFW 内容放开
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      默认关闭：/image、/photo 的画面提示词维持常规含蓄风格，露骨性器官与性行为不直接入词
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={nsfwEnabled}
                  aria-label="NSFW 内容放开"
                  onClick={() => onNsfwEnabledChange(!nsfwEnabled)}
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition",
                    nsfwEnabled
                      ? "bg-primary"
                      : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all",
                      nsfwEnabled ? "left-[1.375rem]" : "left-0.5",
                    )}
                  />
                </button>
              </div>
              {nsfwEnabled ? (
                <p className="mt-2 rounded-xl border border-primary/30 bg-primary/10 px-2.5 py-2 text-xs leading-relaxed text-foreground">
                  已开启：提示词对裸体、自慰、性交、BDSM 等内容原样呈现并主动补全性器官专业术语，拒绝、改写或评价均不再发生。仅限成年虚构创作，开关状态跟随账号、跨设备同步；实际能否出图仍取决于出图服务的内容审核。
                </p>
              ) : null}
            </div>
          ) : null}

          {onAutoPhotoChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <Camera
                    className={
                      autoPhoto
                        ? "mt-0.5 h-4 w-4 shrink-0 text-primary"
                        : "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      她会自动拍照发你
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      开着时，女友聊天里她聊到兴头会主动拍张照片发给你（好感越高越愿意发）。为避免刷屏和超支，两张自动照片之间有冷却间隔，每张仍按普通出图计费、发送前照常弹费用确认。
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPhoto}
                  aria-label="她会自动拍照发你"
                  onClick={() => onAutoPhotoChange(!autoPhoto)}
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition",
                    autoPhoto ? "bg-primary" : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all",
                      autoPhoto ? "left-[1.375rem]" : "left-0.5",
                    )}
                  />
                </button>
              </div>
            </div>
          ) : null}


          {onAutoReasonEnabledChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <BrainCircuit
                    className={
                      autoReasonEnabled
                        ? "mt-0.5 h-4 w-4 shrink-0 text-primary"
                        : "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      自动推理 · 替你想好下一步
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      默认关闭。开启后她回复完会站在你的角度想几条可以回她的话，点一下直接发出（候选生成按普通对话计费）
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoReasonEnabled}
                  aria-label="自动推理"
                  onClick={() => onAutoReasonEnabledChange(!autoReasonEnabled)}
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition",
                    autoReasonEnabled
                      ? "bg-primary"
                      : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all",
                      autoReasonEnabled ? "left-[1.375rem]" : "left-0.5",
                    )}
                  />
                </button>
              </div>

              {autoReasonEnabled && onAutoReasonModeChange ? (
                <div className="mt-2.5 border-t border-border/70 pt-2.5">
                  <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    推理模式
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "choices", label: "候选回复", desc: "3 条对话 + 2 条动作，点了才发" },
                        { id: "auto", label: "AI 自动回复", desc: "自动接话推进对话" },
                      ] as const
                    ).map((m) => {
                      const selected = autoReasonMode === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onAutoReasonModeChange(m.id)}
                          className={cn(
                            "rounded-xl border px-2.5 py-1.5 text-left transition",
                            selected
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-background/70 text-foreground hover:border-primary/40",
                          )}
                        >
                          <span className="block text-xs font-medium">{m.label}</span>
                          <span className="mt-0.5 block text-[10px] text-muted-foreground">
                            {m.desc}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {autoReasonMode === "auto" ? (
                    <p className="mt-2 rounded-xl border border-primary/30 bg-primary/10 px-2.5 py-2 text-[11px] leading-relaxed text-foreground">
                      自动回复会连续替你接话，最多连 6 轮就停下来等你；你随时发一条消息即可打断，不会无人值守一直扣费。
                    </p>
                  ) : (
                    <p className="mt-2 rounded-xl border border-border bg-secondary/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                      她回完（包括你发 /action 动作的那轮）会在气泡下面给出 5 个选项：「可以这样回她」是直接发出去的对话，「或直接做点什么」是动作选项，点了会以动作发出、先看现场旁白再看她的反应。每条前面的小箭头是选了之后她好感的大致走向：<span className="text-primary">↑ 升</span>、<span className="text-destructive">↓ 掉</span>、<span className="text-foreground">－ 差不多</span>，实际结算仍按她的性格和当时的状态来。
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 卡片一：生成路线（国内 / 海外），图片与视频共用这一个总开关 */}
          {onApiRouteChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 shrink-0 text-primary" />
                <span className="text-sm font-medium text-foreground">
                  生成路线（费用从哪个账号扣）
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {(
                  [
                    {
                      id: "platform",
                      label: "国内路线",
                      hint: "扣本站登录账号额度，不用填 Key",
                    },
                    {
                      id: "overseas",
                      label: "海外路线",
                      hint: "标准模型与 AI 应用都扣海外积分",
                    },
                  ] as const
                ).map((r) => {
                  const selected = apiRoute === r.id
                  return (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onApiRouteChange(r.id)}
                      className={cn(
                        "rounded-xl border px-2.5 py-1.5 text-left transition",
                        selected
                          ? "border-primary bg-primary/15 font-medium text-primary"
                          : "border-border bg-background/70 text-foreground hover:border-primary/40",
                      )}
                    >
                      <span className="block text-xs">{r.label}</span>
                      <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                        {r.hint}
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {apiRoute === "overseas"
                  ? "海外路线：图片和视频都走 RunningHub 海外站、扣你海外账号的积分。万相 3.0、Seedance 视频和 Seedream 标准版用企业级共享 Key；Seedream 积分版、万相 2.2 积分版、Qwen 改图和 Krea2 文生图用消费级会员 Key。两把 Key 不能互换，填错类型会被直接拒（错误码 1014）。"
                  : "国内路线：图片和视频全部走本站平台通道，扣你登录账号在本站的额度，不用填任何 Key。Qwen 改图和 Krea2 文生图是海外站的 AI 应用，国内路线下用不了（下面会置灰）。"}
              </p>
            </div>
          ) : null}

          {/* 卡片二：海外版两把 Key（仅海外路线需要） */}
          {apiRoute === "overseas" &&
          onRhGlobalEntKeyChange &&
          onRhGlobalCsmKeyChange &&
          onRhGlobalKeyVerify ? (
            <div className="space-y-3 rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 shrink-0 text-primary" />
                <span className="text-sm font-medium text-foreground">
                  海外版 API Key
                </span>
              </div>
              <RhKeyField
                label="企业级共享 Key（万相3.0、Seedance 视频、Seedream 标准版）"
                hint="在官网「企业级-共享 API」页新建；标准模型只认这一把，扣海外积分"
                value={rhGlobalEntKey}
                onChange={onRhGlobalEntKeyChange}
                onVerify={() => onRhGlobalKeyVerify("ent")}
                portalUrl={RHG_ENT_KEY_PORTAL_URL}
                portalText="去企业级页面建 Key ↗"
              />
              <RhKeyField
                label="消费级会员 Key（积分版模型与 AI 应用）"
                hint="在官网「消费级」页新建；Seedream / 万相积分版、Qwen、Krea2 都走这一把"
                value={rhGlobalCsmKey}
                onChange={onRhGlobalCsmKeyChange}
                onVerify={() => onRhGlobalKeyVerify("csm")}
                portalUrl={RHG_CSM_KEY_PORTAL_URL}
                portalText="去消费级页面建 Key ↗"
              />
            </div>
          ) : null}

          {/* 卡片三：图片模型（与视频模型并列同级） */}
          {onPhotoEngineChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Camera className="h-3.5 w-3.5 text-primary" />
                图片模型
                <span className="font-normal">
                  （{apiRoute === "overseas" ? "海外路线" : "国内路线"}）
                </span>
              </div>
              <div className="space-y-1.5">
                {PHOTO_ENGINE_OPTIONS.map((opt) => {
                  const selected = photoEngine === opt.id
                  const usable = apiRoute === "overseas" ? opt.global : opt.cn
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      disabled={!usable}
                      onClick={() => onPhotoEngineChange(opt.id)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition",
                        !usable
                          ? "cursor-not-allowed border-border/60 bg-muted/30 text-muted-foreground/60"
                          : selected
                            ? "border-primary bg-primary/15 font-medium text-primary"
                            : "border-border bg-background/70 text-foreground hover:border-primary/40",
                      )}
                    >
                      <span>
                        <span className="block text-xs">{opt.label}</span>
                        <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                          {usable ? opt.hint : "海外站的 AI 应用，切到海外路线才能用"}
                        </span>
                      </span>
                      {selected ? (
                        <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">
                          已选
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
                  {photoEngine === "qwen-edit" && onOverseasImageParamsChange ? (
                    <div className="mt-2 rounded-xl border border-border bg-background/70 p-2">
                      <div className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-medium text-muted-foreground">
                        <Camera className="h-3.5 w-3.5 text-primary" />
                        Qwen 改图走哪个应用
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {QWEN_APP_MODE_OPTIONS.map((opt) => {
                          const selected = qwenAppMode === opt.id
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                onOverseasImageParamsChange({ qwenAppMode: opt.id })
                              }
                              className={cn(
                                "rounded-lg border px-2 py-1.5 text-xs transition",
                                selected
                                  ? "border-primary bg-primary/15 font-medium text-primary"
                                  : "border-border text-muted-foreground hover:border-primary/40",
                              )}
                            >
                              {opt.label}
                              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                                {opt.hint}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                      <p className="mt-1.5 px-0.5 text-[10px] leading-relaxed text-muted-foreground">
                        两档共用同一套参数与 LoRA，费用按所选应用实际价格扣；高速档日常够用，质量档出片更精细但等待更久
                      </p>
                    </div>
                  ) : null}

                  {photoEngine === "qwen-edit" && onOverseasImageParamsChange ? (
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <label className="block">
                        <span className="mb-1 block text-[10px] text-muted-foreground">画幅</span>
                        <select
                          value={qwenAspectRatio}
                          onChange={(e) =>
                            onOverseasImageParamsChange({ qwenAspectRatio: e.target.value })
                          }
                          className="w-full rounded-lg border border-border bg-background/70 px-1.5 py-1 text-[11px] text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {WAN30_RATIO_OPTIONS.filter((r) => r !== "adaptive").map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[10px] text-muted-foreground">百万像素</span>
                        <select
                          value={qwenMegapixels}
                          onChange={(e) =>
                            onOverseasImageParamsChange({ qwenMegapixels: e.target.value })
                          }
                          className="w-full rounded-lg border border-border bg-background/70 px-1.5 py-1 text-[11px] text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {["1", "2", "3", "4"].map((m) => (
                            <option key={m} value={m}>{m}M</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[10px] text-muted-foreground">参考分辨率</span>
                        <select
                          value={qwenRefResolution}
                          onChange={(e) =>
                            onOverseasImageParamsChange({ qwenRefResolution: e.target.value })
                          }
                          className="w-full rounded-lg border border-border bg-background/70 px-1.5 py-1 text-[11px] text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {["1024", "1328", "1472", "1536", "2048"].map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <p className="col-span-3 text-[10px] leading-relaxed text-muted-foreground">
                        默认 3:4、3M、参考分辨率 1472；改图会把当前返图参考图与提示词一起发给应用
                      </p>
                    </div>
                  ) : null}

                  {photoEngine === "qwen-edit" && onOverseasImageParamsChange ? (
                    <QwenLoraFields
                      loras={normalizeLoraSlots(qwenLoras ?? QWEN_DEFAULT_LORAS)}
                      onChange={(next) =>
                        onOverseasImageParamsChange({ qwenLoras: next })
                      }
                    />
                  ) : null}

                  {photoEngine === "krea2" && onOverseasImageParamsChange ? (
                    <div className="mt-2">
                      <label className="block">
                        <span className="mb-1 block text-[10px] text-muted-foreground">画幅</span>
                        <select
                          value={kreaAspectRatio}
                          onChange={(e) =>
                            onOverseasImageParamsChange({ kreaAspectRatio: e.target.value })
                          }
                          className="w-full rounded-lg border border-border bg-background/70 px-2 py-1 text-[11px] text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {WAN30_RATIO_OPTIONS.filter((r) => r !== "adaptive").map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                        Krea2 是纯文生图：只用提示词出图，不传参考图，默认 3:4
                      </p>
                    </div>
                  ) : null}
            </div>
          ) : null}
          {onVideoEnabledChange ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <Clapperboard
                    className={
                      videoEnabled
                        ? "mt-0.5 h-4 w-4 shrink-0 text-primary"
                        : "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      她能拍视频发你（/video）
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      默认关闭。开启后聊天里才会出现 /video 命令，她会按你们此刻的情景拍一段带声音的小视频发给你（好感越高越愿意拍）。
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={videoEnabled}
                  aria-label="她能拍视频发你"
                  onClick={() => onVideoEnabledChange(!videoEnabled)}
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition",
                    videoEnabled ? "bg-primary" : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all",
                      videoEnabled ? "left-[1.375rem]" : "left-0.5",
                    )}
                  />
                </button>
              </div>

              {videoEnabled ? (
                <div className="mt-2.5 space-y-2.5 border-t border-border/70 pt-2.5">
                  <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs leading-relaxed text-foreground">
                    ⚠️ 视频生成会消耗较高费用：每段约 ¥0.5 起，随时长、清晰度、模型档位递增，远高于单张照片。每次生成前都会先弹费用确认，你点确认才会真正扣费。
                  </p>

                  {onVideoParamsChange ? (
                    <div className="space-y-2.5">
                      {/* 视频模型：清单固定，可用性跟随「国内 / 海外」路线开关。
                          当前路线下没有的端点（国内没有 Seedance 2.5 Flash）置灰不可点 */}
                      <div>
                        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <Clapperboard className="h-3.5 w-3.5 text-primary" />
                          视频模型
                          <span className="font-normal">
                            （{apiRoute === "overseas" ? "海外路线" : "国内路线"}）
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {VIDEO_RETURN_MODELS.map((m) => {
                            const selected = videoModel === m.id
                            const usable = apiRoute === "overseas" ? m.global : m.cn
                            return (
                              <button
                                key={m.id}
                                type="button"
                                aria-pressed={selected}
                                disabled={!usable}
                                onClick={() => onVideoParamsChange({ videoModel: m.id })}
                                className={cn(
                                  "flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition",
                                  !usable
                                    ? "cursor-not-allowed border-border/60 bg-muted/30 text-muted-foreground/60"
                                    : selected
                                      ? "border-primary bg-primary/15 font-medium text-primary"
                                      : "border-border bg-background/70 text-foreground hover:border-primary/40",
                                )}
                              >
                                <span>
                                  <span className="block text-xs">{m.label}</span>
                                  <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                                    {usable ? m.hint : m.unavailableHint || "当前路线用不了"}
                                  </span>
                                </span>
                                {selected ? (
                                  <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">
                                    已选
                                  </span>
                                ) : null}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {/* 原「路线二：海外通道（企业级 Key）」模型分组已移除：万相 3.0 只能走
                          标准模型端点，而该端点平台限定「仅限企业级-共享 API Key 调用」，
                          消费级会员 Key 提交回 errorCode 1014（2026-11-21 实测） */}

                      {/* 视频参数：万相 3.0 的独立参数区已随海外标准通道停用一并移除，
                          只剩 Seedance 通用一套 */}
                        <div className="grid grid-cols-2 gap-2 border-t border-border/70 pt-2.5">
                          <label className="block">
                            <span className="mb-1 block text-xs font-medium text-muted-foreground">
                              画幅比例{wan22Points ? "（跟随参考图）" : ""}
                            </span>
                            <select
                              value={videoRatio}
                              disabled={wan22Points}
                              onChange={(e) =>
                                onVideoParamsChange({ videoRatio: e.target.value })
                              }
                              className="w-full rounded-xl border border-border bg-background/70 px-2.5 py-1.5 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              {VIDEO_RATIO_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block">
                            <span className="mb-1 block text-xs font-medium text-muted-foreground">
                              生成时长
                            </span>
                            <select
                              value={videoDuration}
                              onChange={(e) =>
                                onVideoParamsChange({ videoDuration: e.target.value })
                              }
                              className="w-full rounded-xl border border-border bg-background/70 px-2.5 py-1.5 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              {VIDEO_DURATION_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="col-span-2 block">
                            <span className="mb-1 block text-xs font-medium text-muted-foreground">
                              分辨率{wan22Points ? "（由应用决定）" : ""}
                            </span>
                            <select
                              value={videoResolution}
                              disabled={wan22Points}
                              onChange={(e) =>
                                onVideoParamsChange({
                                  videoResolution: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-border bg-background/70 px-2.5 py-1.5 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              {VIDEO_RESOLUTION_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <p className="col-span-2 text-[11px] leading-relaxed text-muted-foreground">
                            {wan22Points
                              ? "万相 2.2 积分版只使用参考图、提示词和时长，费用扣海外积分；其余参数由应用决定。"
                              : "声音与真人模式默认开启。选 Seedance 2.5 时画幅自动跟随首帧照片（该档只支持自适应），且支持更长时长。"}
                          </p>
                        </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {onUploadContent ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <CloudUpload className="h-4 w-4 shrink-0 text-primary" />
                <span className="text-sm font-medium text-foreground">
                  一键上传到账号
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                把这台设备上的全部对话、参考图和设置存进你的账号，图片会转成永久链接不会失效。换手机、换浏览器登录后自动带出来，不再各存各的。
              </p>
              <button
                type="button"
                disabled={uploadingContent}
                onClick={() => {
                  setLocalMsg("")
                  void onUploadContent()
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-95 disabled:opacity-60"
              >
                {uploadingContent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                {uploadingContent ? "正在上传…" : "立即上传全部内容"}
              </button>
              {uploadContentMessage ? (
                <p
                  className={cn(
                    "mt-2 rounded-xl border px-3 py-2 text-xs",
                    /失败|请先|失效|还没有|太频繁/.test(uploadContentMessage)
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : "border-primary/25 bg-primary/10 text-foreground",
                  )}
                >
                  {uploadContentMessage}
                </p>
              ) : null}
            </div>
          ) : null}

          {(saveMessage || localMsg) && (
            <p
              className={cn(
                "rounded-xl border px-3 py-2 text-xs",
                /失败|请先|错误/.test(saveMessage || localMsg)
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-primary/25 bg-primary/10 text-foreground",
              )}
            >
              {saveMessage || localMsg}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-full border border-border bg-card px-3.5 py-1.5 text-sm text-muted-foreground shadow-sm hover:text-foreground"
            >
              关闭
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                void (async () => {
                  try {
                    await onSave()
                    setLocalMsg("已保存")
                  } catch (err) {
                    setLocalMsg(
                      err instanceof Error ? err.message : "保存失败",
                    )
                  }
                })()
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              保存
            </button>
          </div>

          {latestLog ? (
            <div className="rounded-2xl border border-border bg-secondary/40">
              <button
                type="button"
                onClick={() => setLogOpen(!logOpen)}
                aria-expanded={logOpen}
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ScrollText className="h-4 w-4 shrink-0 text-primary" />
                  <span className="text-sm font-medium text-foreground">
                    更新日志
                  </span>
                  <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {latestLog.version} 定版
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {logOpen ? "收起 ▲" : "展开 ▼"}
                </span>
              </button>

              {logOpen ? (
                <div className="border-t border-border px-3 pb-3 pt-2">
                  <p className="text-xs text-muted-foreground">
                    当前版本 {APP_VERSION} · 保留历史每一版的更新内容
                  </p>
                  <div className="mt-2 flex gap-1.5">
                    {(
                      [
                        { key: "brief", label: "简略版" },
                        { key: "detail", label: "详细版" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setLogTab(t.key)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs transition",
                          logTab === t.key
                            ? "border-primary bg-primary/15 font-medium text-primary"
                            : "border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* 全部版本按新→旧排列，每一版的简略/详细内容都保留可查 */}
                  <div className="mt-2 max-h-[45vh] space-y-3 overflow-y-auto pr-1">
                    {CHANGELOG.map((log) => (
                      <section
                        key={log.version}
                        className="rounded-2xl border border-border/70 bg-background/40 p-3"
                      >
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                            {log.version}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {log.date} · {log.headline}
                          </span>
                        </div>
                        {logTab === "brief" ? (
                          <ul className="space-y-1.5">
                            {log.brief.map((line) => (
                              <li
                                key={line}
                                className="flex gap-1.5 break-words text-xs leading-relaxed text-foreground"
                              >
                                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" />
                                {line}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="space-y-3">
                            {log.detail.map((sec) => (
                              <div key={sec.group}>
                                <p className="text-xs font-semibold text-primary">
                                  {sec.group}
                                </p>
                                <ul className="mt-1 space-y-1">
                                  {sec.items.map((line) => (
                                    <li
                                      key={line}
                                      className="flex gap-1.5 break-words text-xs leading-relaxed text-muted-foreground"
                                    >
                                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/50" />
                                      {line}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
