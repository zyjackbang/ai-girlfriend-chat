import { useEffect, useState } from "react"
import {
  Brain,
  Heart,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Shirt,
  Sparkles,
  Unlock,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { useAdminMode } from "@/lib/adminMode"
import {
  GirlMemoryContent,
  type GirlMemoryView,
} from "@/components/home/GirlMemoryDialog"
import {
  BODY_PART_META,
  INTIMACY_STAGES,
  OUTFIT_STAGES,
  bodyPartState,
  defaultGirlStatus,
  localDayTag,
  intimacyStage,
  intimacyThresholdFor,
  outfitMaxFor,
  type GirlStatus,
  type GirlTemperament,
} from "@/pages/Home/useHome"
import {
  AFFECTION_LEVEL_NAMES,
  CORRUPTION_LEVEL_NAMES,
  DEPENDENCE_LEVEL_NAMES,
  GIRL_STATUS_MAX,
  GIRL_STATUS_MIN,
  clampGirlStatusValue,
  girlStatusLevel,
} from "@/lib/girlfriendStatusRules"

export type GirlPanelTab = "status" | "memory"

/** 每个服饰阶段的 5 个预设子选项（选定值存 girlStatus.outfitDetails，进对话与返图） */
const OUTFIT_DETAIL_PRESETS: Record<number, string[]> = {
  0: ["利落西装套装", "优雅连衣长裙", "白衬衫配百褶裙", "风衣配裙装", "露肩晚礼服"],
  1: ["T恤配牛仔裤", "针织衫配半裙", "卫衣配短裤", "清新碎花连衣裙", "宽松T恤下衣失踪"],
  2: ["丝绸吊带睡裙", "纯棉长袖睡衣套装", "宽大T恤真空上阵", "蕾丝边睡袍", "柔软浴袍"],
  3: ["比基尼", "连体泳衣", "分体泳衣配沙滩裤", "透视纱罩配泳衣", "细带系绳比基尼"],
  4: ["黑色蕾丝内衣套装", "透视情趣睡裙", "女仆装情趣款", "兔女郎连体衣", "吊带袜配长筒袜"],
}
const OUTFIT_CUSTOM = "__custom__"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  status: GirlStatus | null
  /** 她的性格档案（决定这一款怎么涨、吃什么招） */
  temperament: GirlTemperament
  /** 每次改动立刻写回会话（随快照自动持久化+云同步） */
  onChange: (next: GirlStatus) => void
  /** 打开时默认落在哪一页卡：左键/长按头像=状态，右键头像=记忆 */
  initialTab?: GirlPanelTab
  /** 「记忆」页卡数据 */
  personaName?: string
  memory?: GirlMemoryView | null
  /** 长期记忆自动定期整理开关 */
  memoryAutoTidy?: boolean
  onMemoryAutoTidyChange?: (on: boolean) => void
  /** 手动「立即整理」 */
  onTidyMemoryNow?: () => void
  /** 长期记忆手动管理：整卡替换（删条/补条/编辑全文/清空） */
  onMemoryLongTermSave?: (text: string) => void
  memoryTidyBusy?: boolean
  memoryTidyMessage?: string
  /** 同步角色卡：把当前对话的角色更新为角色库里编辑后的最新版本 */
  onSyncPersona?: () => void
  /** 当前对话角色是否与角色库版本一致（false = 有编辑未同步） */
  personaOutOfDate?: boolean
}

function StatRow({
  label,
  value,
  locked,
  lockHint,
  onStep,
  fillPct,
  tier,
  midMark,
}: {
  label: string
  value: number
  locked?: boolean
  lockHint?: string
  onStep?: (delta: number) => void
  /** 进度条填充百分比；缺省直接用 value（0-100 的身体敏感度行） */
  fillPct?: number
  /** 数值旁的档位名（三轴五级） */
  tier?: string
  /** 轨道中点画一道分界（三轴 0 值落在 1/3 处，不额外标记） */
  midMark?: boolean
}) {
  const width = fillPct ?? value
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-xs text-muted-foreground">
        {label}
      </span>
      <div className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary">
        {midMark ? (
          <span
            className="absolute top-0 z-10 h-full w-px bg-background/70"
            style={{ left: `${((0 - GIRL_STATUS_MIN) / (GIRL_STATUS_MAX - GIRL_STATUS_MIN)) * 100}%` }}
          />
        ) : null}
        <div
          className={cn(
            "h-full rounded-full transition-all",
            locked ? "bg-muted-foreground/40" : "bg-primary",
          )}
          style={{ width: `${Math.max(0, Math.min(100, width))}%` }}
        />
      </div>
      <span className="w-7 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
        {value}
      </span>
      {tier ? (
        <span className="w-10 shrink-0 text-right text-[11px] text-primary">
          {tier}
        </span>
      ) : null}
      {locked ? (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" />
          {lockHint || "未解锁"}
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label={`${label}减5`}
            onClick={() => onStep?.(-5)}
            className="flex h-6 w-6 items-center justify-center rounded-full border border-border/70 text-xs hover:bg-secondary"
          >
            −
          </button>
          <button
            type="button"
            aria-label={`${label}加5`}
            onClick={() => onStep?.(5)}
            className="flex h-6 w-6 items-center justify-center rounded-full border border-border/70 text-xs hover:bg-secondary"
          >
            ＋
          </button>
        </span>
      )}
    </div>
  )
}

/** 单个身体部位行：名称 + 当下状态（专属图标/状态词/进度条）+ 敏感系数：N。
 *  两层分开：状态随对话实时起伏、人人可看；系数是这处有多敏、−/＋ 微调只在管理员模式下出现。
 *  未开窍只显示开窍提示 */
function BodyPartRow({
  label,
  arousal,
  sens,
  stateText,
  locked,
  lockHint,
  canEdit,
  onStep,
}: {
  label: string
  /** 当下唤起：决定状态词、图标与进度条 */
  arousal: number
  /** 敏感系数：决定这处有多敏 */
  sens: number
  stateText: string
  /** 玩法层面的未开窍（亲密阶段没到），与管理员模式无关 */
  locked?: boolean
  lockHint?: string
  /** 只有增减敏感系数需要管理员模式；未开启时这里不留锁、不提示 */
  canEdit?: boolean
  onStep?: (delta: number) => void
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-background/50 px-2.5 py-2">
      <div className="flex items-center gap-2">
        <span className="w-9 shrink-0 text-xs font-medium text-card-foreground">
          {label}
        </span>
        {locked ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
            {lockHint}
          </span>
        ) : (
          <>
            <span className="shrink-0 text-[11px] font-medium text-primary">
              {stateText}
            </span>
            <div className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.max(0, Math.min(100, arousal))}%` }}
              />
            </div>
          </>
        )}
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          系数：{sens}
        </span>
        {locked ? (
          <Lock className="h-3 w-3 shrink-0 text-muted-foreground/70" />
        ) : canEdit ? (
          <span className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              aria-label={`${label}敏感系数减5`}
              onClick={() => onStep?.(-5)}
              className="flex h-5 w-5 items-center justify-center rounded-full border border-border/70 text-[10px] hover:bg-secondary"
            >
              −
            </button>
            <button
              type="button"
              aria-label={`${label}敏感系数加5`}
              onClick={() => onStep?.(5)}
              className="flex h-5 w-5 items-center justify-center rounded-full border border-border/70 text-[10px] hover:bg-secondary"
            >
              ＋
            </button>
          </span>
        ) : (
          // 非管理员：纯展示，尾部留位保持行宽一致
          <span className="h-5 w-[42px] shrink-0" />
        )}
      </div>
    </div>
  )
}

/** 她此刻的状态：好感 / 依赖 / 堕落 / 服饰 / 身体敏感点，堕落值到阈值解锁下一层；
 *  合并「记忆」页卡——右击头像直接落在记忆页，状态与记忆同窗分别查看 */
export function GirlStatusDialog({
  open,
  onOpenChange,
  status,
  temperament,
  onChange,
  initialTab = "status",
  personaName,
  memory,
  memoryAutoTidy = true,
  onMemoryAutoTidyChange,
  onTidyMemoryNow,
  onMemoryLongTermSave,
  memoryTidyBusy = false,
  memoryTidyMessage = "",
  onSyncPersona,
  personaOutOfDate = false,
}: Props) {
  // 重置走两步确认：第一次点只是把按钮变成「确定重置？」，再点才真的清零
  const [resetting, setResetting] = useState(false)
  const [tab, setTab] = useState<GirlPanelTab>(initialTab)
  // 数值锁：挂管理员模式——解锁入口在聊天页顶部「管理员」，这里只显示状态
  const { unlocked } = useAdminMode()
  // 服饰子选项的自定义输入行（同一时间只展开一行）
  const [customOpenIndex, setCustomOpenIndex] = useState<number | null>(null)
  const [customDraft, setCustomDraft] = useState("")
  // 每次打开都落回调用方指定的页卡（左键=状态、右键=记忆），并复位输入区
  // （管理员解锁状态刻意不复位：解锁跟随账号全局有效）
  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setResetting(false)
      setCustomOpenIndex(null)
    }
  }, [open, initialTab])
  if (!status) return null
  const stage = intimacyStage(status.corruption)
  const outfitMax = outfitMaxFor(status.corruption)
  const patch = (p: Partial<GirlStatus>) => onChange({ ...status, ...p })
  const clamp = (v: number) => Math.max(0, Math.min(100, v))
  // 三轴新量表 -50~100；进度条按 (v+50)/150 归一化
  const axisClamp = (v: number) => clampGirlStatusValue(v, 0)
  const axisFill = (v: number) =>
    ((v - GIRL_STATUS_MIN) / (GIRL_STATUS_MAX - GIRL_STATUS_MIN)) * 100
  // 某阶段的具体装束：空文本 = 清掉（回到阶段整体）
  const patchOutfitDetail = (i: number, text: string) => {
    const next: Record<string, string> = { ...(status.outfitDetails ?? {}) }
    // 与反推侧的清洗上限保持一致：逐件装束细节放宽到 120 字
    const v = text.trim().slice(0, 120)
    if (v) next[String(i)] = v
    else delete next[String(i)]
    patch({ outfitDetails: next })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setResetting(false)
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2 title-ink-solid">
            <Heart className="h-4 w-4 text-primary" />
            她的状态与记忆
          </DialogTitle>
          <DialogDescription>
            好感不是匀速涨上去的数字。常来找她、接住她的情绪，热度就一直温着；一旦长时间不聊天，头几个小时余温还在，再往后会越凉越快——不同性格的她熬得住的时间不一样。郑重告白、久别重逢会让她心头一热跃升，而提分手、深爱时被羞辱，则是跳水式的一落。她此刻的态度也不是一到某个数值整个人突变：好感在档位之间会像两种颜色化开，带着上一档的余味、或压不住下一档的苗头，口吻是平滑过渡的。记忆页看她此刻记着什么。
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as GirlPanelTab)}
          className="min-w-0"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="status" className="gap-1.5">
              <Heart className="h-3.5 w-3.5" />
              对你的状态
            </TabsTrigger>
            <TabsTrigger value="memory" className="gap-1.5">
              <Brain className="h-3.5 w-3.5" />
              她的记忆
            </TabsTrigger>
          </TabsList>

          <TabsContent value="status" className="mt-4">
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {/* 数值锁状态（只读）：解锁入口在聊天页顶部「管理员」 */}
          <div className="rounded-2xl border border-border/70 bg-card/60 p-3">
            <div className="flex items-center gap-2">
              {unlocked ? (
                <Unlock className="h-3.5 w-3.5 shrink-0 text-primary" />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              )}
              <p className="min-w-0 flex-1 text-xs text-card-foreground">
                {unlocked
                  ? "管理员模式已开启 · 数值可自由调整"
                  : "数值已保护 · 在聊天页顶部「管理员」输密码解锁"}
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-border/70 bg-primary/10 px-3 py-2.5">
            <div className="text-xs font-medium text-primary">
              她的性格「{temperament.label}」
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {temperament.growthHint}
            </p>
          </div>
          {/* 同步角色卡：她在角色库里被编辑过 → 一键把最新设定带进来 */}
          {onSyncPersona ? (
            <button
              type="button"
              onClick={onSyncPersona}
              title="把角色库里编辑后的最新设定更新到当前对话"
              className={cn(
                "flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition",
                personaOutOfDate
                  ? "border-primary bg-primary/15 font-medium text-primary hover:bg-primary/25"
                  : "border-border/70 text-muted-foreground hover:bg-secondary",
              )}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {personaOutOfDate
                ? "角色卡有更新，点此同步"
                : "同步角色卡（当前已是最新）"}
            </button>
          ) : null}
          <div className="space-y-2 rounded-2xl border border-border/70 bg-card/60 p-3">
            <StatRow
              label="好感度"
              value={status.affection}
              locked={!unlocked}
              lockHint="已锁定"
              fillPct={axisFill(status.affection)}
              tier={AFFECTION_LEVEL_NAMES[girlStatusLevel(status.affection) - 1]}
              midMark
              onStep={(d) => patch({ affection: axisClamp(status.affection + d) })}
            />
            <StatRow
              label="依赖值"
              value={status.dependence}
              locked={!unlocked}
              lockHint="已锁定"
              fillPct={axisFill(status.dependence)}
              tier={DEPENDENCE_LEVEL_NAMES[girlStatusLevel(status.dependence) - 1]}
              midMark
              onStep={(d) => patch({ dependence: axisClamp(status.dependence + d) })}
            />
            <StatRow
              label="堕落值"
              value={status.corruption}
              locked={!unlocked}
              lockHint="已锁定"
              fillPct={axisFill(status.corruption)}
              tier={CORRUPTION_LEVEL_NAMES[girlStatusLevel(status.corruption) - 1]}
              midMark
              onStep={(d) => patch({ corruption: axisClamp(status.corruption + d) })}
            />
            {/* 活力值：只在当天有效，每次开聊按时间与劳累程度重算 */}
            <StatRow
              label="活力值"
              value={typeof status.energy === "number" ? status.energy : 70}
              locked={!unlocked}
              lockHint="已锁定"
              fillPct={typeof status.energy === "number" ? status.energy : 70}
              tier={
                (typeof status.energy === "number" ? status.energy : 70) >= 45
                  ? "精神"
                  : "疲惫"
              }
              onStep={(d) =>
                patch({
                  energy: clamp((status.energy ?? 70) + d),
                  energyDay: localDayTag(),
                })
              }
            />
            <div className="flex items-center justify-between rounded-xl bg-primary/10 px-3 py-2 text-xs">
              <span className="font-medium text-primary">
                当前阶段「{INTIMACY_STAGES[stage]}」
              </span>
              <span className="text-muted-foreground">
                {stage < 3
                  ? `堕落 ${intimacyThresholdFor(stage + 1)} 解锁「${INTIMACY_STAGES[stage + 1]}」`
                  : "已完全交付"}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <Shirt className="h-3.5 w-3.5 text-primary" />
              服饰状态
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => patch({ outfitMode: "ref", outfitAuto: undefined })}
                title="不换装：她就穿当前参考图里那套衣服，换参考图时穿着跟着变"
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition",
                  status.outfitMode === "ref"
                    ? "border-primary bg-primary/15 font-medium text-primary"
                    : "border-border/70 hover:bg-secondary",
                )}
              >
                <RotateCcw className="h-3 w-3" />
                默认（参考图服饰）
              </button>
              <button
                type="button"
                onClick={() => patch({ outfitAuto: true, outfitMode: undefined })}
                title="她按时间和场景自己换装：外出正装、在家家居服、深夜睡衣，范围仍受亲密阶段限制"
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition",
                  status.outfitAuto
                    ? "border-primary bg-primary/15 font-medium text-primary"
                    : "border-border/70 hover:bg-secondary",
                )}
              >
                <Sparkles className="h-3 w-3" />
                自动（按场景换装）
              </button>
              {OUTFIT_STAGES.map((label, i) => {
                const unlocked = i <= outfitMax
                const selected =
                  !status.outfitAuto &&
                  status.outfitMode !== "ref" &&
                  status.outfit === i
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={!unlocked}
                    onClick={() =>
                      patch({ outfit: i, outfitAuto: undefined, outfitMode: undefined })
                    }
                    title={
                      unlocked
                        ? undefined
                        : `堕落值达到 ${intimacyThresholdFor(Math.max(0, i - 1))} 解锁`
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition",
                      selected
                        ? "border-primary bg-primary/15 font-medium text-primary"
                        : unlocked
                          ? "border-border/70 hover:bg-secondary"
                          : "cursor-not-allowed border-border/50 text-muted-foreground/60",
                    )}
                  >
                    {!unlocked ? <Lock className="h-3 w-3" /> : null}
                    {label}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {status.outfitMode === "ref"
                ? "参考图模式：她不换装，就穿当前参考图里那套衣服；以后换了参考图，穿着会跟着变。"
                : status.outfitAuto
                  ? "自动模式：聊天里一出现服饰信息就即刻记录并锁定，保持不变直到下一次换装；能换的范围仍受当前亲密阶段限制。"
                  : "堕落值越高能穿得越少…或者说，敢在你面前穿得越少。"}
            </p>
            {status.outfitAuto &&
            (status.outfitAutoDetail?.trim() || status.outfitAutoNow?.trim()) ? (
              <p className="rounded-xl border border-primary/25 bg-primary/10 px-2.5 py-1.5 text-xs leading-relaxed text-foreground">
                此刻穿着（已锁定）：
                {status.outfitAutoDetail?.trim() || status.outfitAutoNow?.trim()}
                <span className="ml-1 text-muted-foreground">
                  （聊天中出现服饰信息时自动记录，直到下一次换装才会变）
                </span>
              </p>
            ) : null}
            {/* 每个阶段的具体装束子选项：5 个预设 + 自定义输入 */}
            <div className="mt-2 space-y-2 rounded-2xl border border-border/70 bg-card/60 p-3">
              <p className="text-xs font-medium text-card-foreground">
                每类的具体装束（预设或自定义）
              </p>
              {OUTFIT_STAGES.map((label, i) => {
                const stageUnlocked =
                  i <= outfitMax && !status.outfitAuto && status.outfitMode !== "ref"
                const current = status.outfitDetails?.[String(i)] ?? ""
                const isCustom =
                  !!current &&
                  !(OUTFIT_DETAIL_PRESETS[i] ?? []).includes(current)
                return (
                  <div key={label} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-16 shrink-0 text-xs text-muted-foreground">
                        {label}
                      </span>
                      <select
                        value={isCustom ? OUTFIT_CUSTOM : current}
                        disabled={!stageUnlocked}
                        title={
                          stageUnlocked
                            ? undefined
                            : status.outfitAuto
                              ? "自动模式下她自己搭配穿着，手动装束不生效"
                              : `堕落值达到 ${intimacyThresholdFor(Math.max(0, i - 1))} 解锁`
                        }
                        onChange={(e) => {
                          const v = e.target.value
                          if (v === OUTFIT_CUSTOM) {
                            setCustomOpenIndex(i)
                            setCustomDraft(isCustom ? current : "")
                            return
                          }
                          setCustomOpenIndex(null)
                          patchOutfitDetail(i, v)
                        }}
                        className="h-8 min-w-0 flex-1 rounded-xl border border-border/70 bg-background px-2 text-xs text-card-foreground outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">默认（按阶段整体）</option>
                        {(OUTFIT_DETAIL_PRESETS[i] ?? []).map((preset) => (
                          <option key={preset} value={preset}>
                            {preset}
                          </option>
                        ))}
                        <option value={OUTFIT_CUSTOM}>自定义…</option>
                      </select>
                    </div>
                    {customOpenIndex === i ? (
                      <div className="flex items-center gap-2 sm:pl-[4.5rem]">
                        <input
                          value={customDraft}
                          onChange={(e) => setCustomDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && customDraft.trim()) {
                              patchOutfitDetail(i, customDraft)
                              setCustomOpenIndex(null)
                            }
                          }}
                          placeholder="描述这类的具体装束（120 字内）"
                          maxLength={120}
                          className="h-8 min-w-0 flex-1 rounded-xl border border-border/70 bg-background px-2 text-xs text-card-foreground outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          disabled={!customDraft.trim()}
                          onClick={() => {
                            patchOutfitDetail(i, customDraft)
                            setCustomOpenIndex(null)
                          }}
                          className="shrink-0 rounded-xl border border-primary/40 px-2.5 py-1 text-xs text-primary transition hover:bg-primary/10 disabled:opacity-50"
                        >
                          保存
                        </button>
                      </div>
                    ) : null}
                  </div>
                )
              })}
              <p className="text-xs text-muted-foreground">
                选好的装束会写进她的自我认知，/image 返图也按这套穿。
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">身体敏感点</div>
            <div className="space-y-1.5 rounded-2xl border border-border/70 bg-card/60 p-2.5">
              {BODY_PART_META.map((m) => {
                // 身体部位默认完整展示，只有一处玩法锁：亲密阶段没到、还没开窍
                const notAwake = stage < m.unlockStage
                const d = status.body[m.key] ?? { sens: m.base, arousal: 0 }
                return (
                  <BodyPartRow
                    key={m.key}
                    label={m.label}
                    arousal={d.arousal}
                    sens={d.sens}
                    stateText={bodyPartState(m, d.arousal)}
                    locked={notAwake}
                    lockHint={
                      m.unlockStage === 0
                        ? "此处还没被开发"
                        : `等亲密到「${INTIMACY_STAGES[m.unlockStage]}」（堕落 ${intimacyThresholdFor(m.unlockStage)}）才开窍`
                    }
                    canEdit={unlocked}
                    onStep={(step) =>
                      patch({
                        body: {
                          ...status.body,
                          [m.key]: {
                            ...d,
                            sens: clamp(d.sens + step),
                          },
                        },
                      })
                    }
                  />
                )
              })}
              <p className="pt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                每个部位分成两层：「状态」是她此刻被撩到、唤起的程度，被爱抚时冲高、停下来就平复，冷静时这处是平静的；「敏感系数」是这处被开发出的敏度，被爱抚才慢慢开发、开发后基本不退，系数越高同样的触碰越容易让她有反应。反复摸同一处她会习惯；开发快慢跟着她的性格、对你的好感和她记不记得你的好走。
              </p>
            </div>
          </div>

          <div className="border-t border-border/60 pt-3">
            <button
              type="button"
              disabled={!unlocked}
              title={unlocked ? undefined : "先解锁才能重置"}
              onClick={() => {
                if (!resetting) {
                  setResetting(true)
                  return
                }
                onChange(defaultGirlStatus())
                setResetting(false)
              }}
              className={cn(
                "inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition",
                !unlocked
                  ? "cursor-not-allowed border-border/50 text-muted-foreground/60"
                  : resetting
                    ? "border-primary bg-primary/15 font-medium text-primary"
                    : "border-border/70 text-muted-foreground hover:bg-secondary",
              )}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting
                ? "确定重置？好感、依赖、堕落和敏感度全部回到起点"
                : "重置这段关系的状态"}
            </button>
          </div>
        </div>
          </TabsContent>

          <TabsContent
            value="memory"
            className="mt-4 max-h-[60vh] overflow-y-auto pr-1"
          >
            {/* 长期记忆整理：自动定期开关 + 手动立即整理 */}
            <div className="mb-3 flex items-center gap-2 rounded-2xl border border-border/70 bg-card/60 p-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-card-foreground">
                  自动定期整理
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  每 2 分钟自动把较早的聊天压进长期记忆卡
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={memoryAutoTidy}
                aria-label="自动定期整理长期记忆"
                onClick={() => onMemoryAutoTidyChange?.(!memoryAutoTidy)}
                className={cn(
                  "relative h-6 w-11 shrink-0 rounded-full border transition",
                  memoryAutoTidy
                    ? "border-primary bg-primary"
                    : "border-border bg-secondary",
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 h-4 w-4 rounded-full bg-card shadow transition-all",
                    memoryAutoTidy ? "left-6" : "left-1",
                  )}
                />
              </button>
              <button
                type="button"
                onClick={() => onTidyMemoryNow?.()}
                disabled={memoryTidyBusy || !onTidyMemoryNow}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-border/70 px-2.5 py-1.5 text-xs text-card-foreground transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
              >
                {memoryTidyBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {memoryTidyBusy ? "整理中…" : "立即整理"}
              </button>
            </div>
            {memoryTidyMessage ? (
              <p className="mb-2 text-xs text-primary">{memoryTidyMessage}</p>
            ) : null}
            <GirlMemoryContent
              personaName={personaName}
              memory={memory ?? null}
              onLongTermSave={onMemoryLongTermSave}
            />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
