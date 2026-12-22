import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from "react"
import {
  BookHeart,
  Camera,
  Check,
  ChevronDown,
  CircleAlert,
  Clapperboard,
  Download,
  FolderCog,
  FolderUp,
  Heart,
  HelpCircle,
  Images,
  Lock,
  Menu,
  MessageSquarePlus,
  Moon,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserRound,
  Users,
  Volume2,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PointAccountMenu } from "@/components/rh/PointAccountMenu"
import { redirectToRhLogin } from "@/lib/rhLogin"
import { useAdminMode } from "@/lib/adminMode"
import type {
  AppWorkspace,
  ChatTemplateId,
  ChatTemplateOption,
  H3Mode,
} from "@/pages/Home/useHome"
import { ModeSwitcher } from "@/components/home/ModeSwitcher"
import { useTheme } from "@/hooks/useTheme"
import { cn } from "@/lib/utils"
import type { SkillLibraryEntry } from "@/lib/skillPack"

type HomeChromeProps = {
  workspace: AppWorkspace
  onWorkspaceChange: (ws: AppWorkspace) => void
  activeMode: H3Mode
  onModeChange: (mode: H3Mode) => void
  needsRhLogin: boolean
  onDismissLoginBanner: () => void
  chatTemplates: ChatTemplateOption[]
  onCreateChatSession: (templateId?: ChatTemplateId) => void
  /** 一键总结当前对话历史分镜 */
  canSummarizeStoryboard?: boolean
  onSummarizeStoryboard?: () => void
  isSummarizingStoryboard?: boolean
  onOpenSettings?: () => void
  /** 打开当前会话的图片图库 */
  onOpenGallery?: () => void
  /** 打开语音朗读 / 音色设置 */
  onOpenVoiceLab?: () => void
  /** 打开返图参考图设置（仅女友会话时传入） */
  onOpenRefPhoto?: () => void
  /** 打开「她的记忆」面板（仅女友会话时传入）：查看/管理长期记忆 */
  onOpenGirlMemory?: () => void
  /** 打开好感度与关系状态面板（仅女友会话时传入） */
  onOpenGirlStatus?: () => void
  /** 打开实验性群聊设置（仅女友会话时传入）：拉一个辅助角色进群 */
  onOpenGroupChat?: () => void
  /** 跳角色管理页（新建/编辑她的设定与语音身份） */
  onOpenPersonas?: () => void
  /** 打开管理员面板（解锁/管理员功能） */
  onOpenAdmin?: () => void
  /** 打开分步使用教程弹窗 */
  onOpenGuide?: () => void
  usingCustomSkill?: boolean
  customSkillName?: string
  skillFileCount?: number
  skillActionMessage?: string
  onExportSkill?: () => void
  onImportSkillFiles?: (files: FileList | File[]) => void | Promise<void>
  onImportSkillFile?: (file: File) => void | Promise<void>
  onResetSkill?: () => void | Promise<void>
  skillLibrary?: SkillLibraryEntry[]
  activeSkillId?: string | null
  onSwitchSkillPack?: (skillId: string) => void | Promise<void>
  onDeleteSkill?: (skillId: string) => void | Promise<void>
}

function GroupLabel({ children }: { children: string }) {
  return (
    <p className="px-2 pb-0.5 pt-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
      {children}
    </p>
  )
}

type MenuRowProps = {
  icon: typeof Heart
  label: string
  hint?: string
  onClick: () => void
  disabled?: boolean
  trailing?: React.ReactNode
}

function MenuRow({ icon: Icon, label, hint, onClick, disabled, trailing }: MenuRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={hint}
      className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-primary/8 disabled:opacity-45"
    >
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">{label}</span>
      {trailing}
    </button>
  )
}

export function HomeChrome({
  workspace,
  onWorkspaceChange,
  activeMode,
  onModeChange,
  needsRhLogin,
  onDismissLoginBanner,
  chatTemplates,
  onCreateChatSession,
  canSummarizeStoryboard = false,
  onSummarizeStoryboard,
  isSummarizingStoryboard = false,
  onOpenSettings,
  onOpenGallery,
  onOpenVoiceLab,
  onOpenRefPhoto,
  onOpenGirlMemory,
  onOpenGirlStatus,
  onOpenGroupChat,
  onOpenPersonas,
  onOpenAdmin,
  onOpenGuide,
  usingCustomSkill = false,
  customSkillName = "",
  skillFileCount = 0,
  skillActionMessage = "",
  onExportSkill,
  onImportSkillFiles,
  onImportSkillFile,
  onResetSkill,
  skillLibrary = [],
  activeSkillId = null,
  onSwitchSkillPack,
  onDeleteSkill,
}: HomeChromeProps) {
  const { isDark, toggleTheme } = useTheme()
  const { unlocked: adminUnlocked } = useAdminMode()
  const [tplOpen, setTplOpen] = useState(false)
  const [adminHelpOpen, setAdminHelpOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [skillExpanded, setSkillExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const tplRef = useRef<HTMLDivElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const folderInputRef = useRef<HTMLInputElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const isGirlfriend = !!onOpenGirlStatus
  const builtinId = workspace === "chat" ? "chat-builtin" : "builtin"
  const builtinName = workspace === "chat" ? "聊天内置" : "H3 内置"
  const currentSkillName = usingCustomSkill
    ? customSkillName || "自定义技能"
    : builtinName

  useEffect(() => {
    if (!tplOpen) return
    const onDoc = (event: MouseEvent) => {
      if (tplRef.current?.contains(event.target as Node)) return
      setTplOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [tplOpen])

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenuOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [menuOpen])

  const runAction = async (action?: () => void | Promise<void>) => {
    if (!action || busy) return
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  const handleFolder = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (files?.length) await runAction(() => onImportSkillFiles?.(files))
    event.target.value = ""
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) await runAction(() => onImportSkillFile?.(file))
    event.target.value = ""
  }

  /** 功能菜单里点入口：先收菜单再执行，避免弹窗背后还挂着下拉 */
  const closeAnd = (fn?: () => void) => () => {
    setMenuOpen(false)
    fn?.()
  }

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-border/70 bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5 px-3 py-1.5 sm:px-4 max-sm:gap-1 max-sm:px-2 max-sm:py-1">
        <div className="flex items-center justify-between gap-1 max-sm:gap-1">
          {onOpenAdmin ? (
            <div className="flex min-w-0 items-center gap-1.5 max-sm:gap-1">
              <button
                type="button"
                onClick={onOpenAdmin}
                title={
                  adminUnlocked
                    ? "管理员模式已开启 · 点击查看管理员功能"
                    : "管理员 · 输密码解锁管理员功能"
                }
                aria-label="管理员模式"
                className={cn(
                  "admin-rainbow inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold shadow-md transition hover:shadow-lg focus-visible:shadow-[var(--focus-ring)] max-sm:h-8 max-sm:gap-1 max-sm:px-2 max-sm:text-xs",
                  adminUnlocked && "admin-rainbow-flow shadow-lg",
                )}
              >
                {adminUnlocked ? (
                  <ShieldCheck className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" />
                ) : (
                  <Lock className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" />
                )}
                管理员模式{adminUnlocked ? " · 已开" : ""}
              </button>
              <button
                type="button"
                onClick={() => setAdminHelpOpen(true)}
                title="管理员模式是干什么的？"
                aria-label="管理员模式说明"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/70 bg-secondary/60 text-muted-foreground transition hover:border-primary/40 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <span />
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 max-sm:gap-1">
            {onOpenGuide ? (
              <button
                type="button"
                onClick={onOpenGuide}
                aria-label="打开分步使用教程"
                title="使用教程（一步步教你操作）"
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-xl border shadow-sm transition focus-visible:shadow-[var(--focus-ring)] max-sm:h-7 max-sm:w-7",
                  "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20",
                )}
              >
                <CircleAlert className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => toggleTheme()}
              aria-label={isDark ? "切换到白天模式" : "切换到黑夜模式"}
              title={isDark ? "切换到白天模式" : "切换到黑夜模式"}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-xl border shadow-sm transition focus-visible:shadow-[var(--focus-ring)] max-sm:h-7 max-sm:w-7",
                isDark
                  ? "border-primary/35 bg-primary/15 text-primary hover:bg-primary/20"
                  : "border-border bg-secondary/80 text-foreground hover:border-primary/35 hover:text-primary",
              )}
            >
              {isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <PointAccountMenu className="rh-acct-menu" />
          </div>
        </div>

        <div className="flex items-center gap-1.5 max-sm:gap-1">
          <ModeSwitcher
            workspace={workspace}
            onWorkspaceChange={onWorkspaceChange}
            activeMode={activeMode}
            onModeChange={onModeChange}
          />

          {workspace === "chat" ? (
            <div className="relative" ref={tplRef}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={tplOpen}
                onClick={() => setTplOpen((value) => !value)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium shadow-sm transition",
                  tplOpen
                    ? "border-primary/45 bg-primary/15 text-primary"
                    : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15",
                )}
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                新对话
                <ChevronDown
                  className={cn("h-3.5 w-3.5 transition", tplOpen && "rotate-180")}
                />
              </button>
              {tplOpen ? (
                <div
                  role="listbox"
                  aria-label="选择聊天模板"
                  className="absolute left-0 top-full z-50 mt-1.5 w-60 overflow-hidden rounded-2xl border border-border bg-card py-1 shadow-md"
                >
                  {chatTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      title={tpl.description}
                      onClick={() => {
                        setTplOpen(false)
                        onCreateChatSession(tpl.id)
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition hover:bg-primary/8"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {tpl.title}
                          </span>
                          {tpl.badge ? (
                            <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
                              {tpl.badge}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                          {tpl.description}
                        </span>
                      </span>
                      <Check className="h-4 w-4 shrink-0 text-transparent" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 三横线：所有零散设置与对话技能的统一入口 */}
          <div className="relative ml-auto" ref={menuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title="更多功能"
              onClick={() => setMenuOpen((value) => !value)}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-xl border shadow-sm transition focus-visible:shadow-[var(--focus-ring)]",
                menuOpen
                  ? "border-primary/45 bg-primary/15 text-primary"
                  : "border-border bg-secondary/80 text-foreground hover:border-primary/35 hover:text-primary",
              )}
            >
              <Menu className="h-4 w-4" />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                aria-label="更多功能"
                className="absolute right-0 top-full z-50 mt-1.5 max-h-[72vh] w-[min(21rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg"
              >
                {isGirlfriend ? (
                  <>
                    <GroupLabel>她</GroupLabel>
                    {onOpenGirlStatus ? (
                      <MenuRow
                        icon={Heart}
                        label="好感度与关系"
                        hint="查看好感 / 依赖 / 堕落等状态数值"
                        onClick={closeAnd(onOpenGirlStatus)}
                      />
                    ) : null}
                    {onOpenGirlMemory ? (
                      <MenuRow
                        icon={BookHeart}
                        label="她的记忆"
                        hint="查看和管理长期记忆卡"
                        onClick={closeAnd(onOpenGirlMemory)}
                      />
                    ) : null}
                    {onOpenRefPhoto ? (
                      <MenuRow
                        icon={Camera}
                        label="返图参考图"
                        hint="设置她的形象参考图，发 /image 她拍给你"
                        onClick={closeAnd(onOpenRefPhoto)}
                      />
                    ) : null}
                    {onOpenPersonas ? (
                      <MenuRow
                        icon={UserRound}
                        label="角色卡管理"
                        hint="新建 / 编辑她，绑定音色与气质"
                        onClick={closeAnd(onOpenPersonas)}
                      />
                    ) : null}
                    {onOpenGroupChat ? (
                      <MenuRow
                        icon={Users}
                        label="群聊（实验性）"
                        hint="拉一个角色卡进群，三个人一起聊"
                        onClick={closeAnd(onOpenGroupChat)}
                        trailing={
                          <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                            实验
                          </span>
                        }
                      />
                    ) : null}
                  </>
                ) : null}

                {onOpenVoiceLab ? (
                  <>
                    <GroupLabel>声音</GroupLabel>
                    <MenuRow
                      icon={Volume2}
                      label="语音朗读与音色"
                      hint="开关朗读、挑选和克隆声音"
                      onClick={closeAnd(onOpenVoiceLab)}
                    />
                  </>
                ) : null}

                {onOpenGallery || onSummarizeStoryboard || onOpenSettings ? (
                  <GroupLabel>对话</GroupLabel>
                ) : null}
                {onOpenGallery ? (
                  <MenuRow
                    icon={Images}
                    label="会话图库"
                    hint="集中查看聊天里的所有图片"
                    onClick={closeAnd(onOpenGallery)}
                  />
                ) : null}
                {onSummarizeStoryboard ? (
                  <MenuRow
                    icon={Clapperboard}
                    label="总结分镜脚本"
                    hint="把当前对话里的独立镜头整理成表格分镜脚本"
                    disabled={!canSummarizeStoryboard || isSummarizingStoryboard}
                    onClick={closeAnd(() => onSummarizeStoryboard())}
                    trailing={
                      isSummarizingStoryboard ? (
                        <span className="text-[10px] text-primary">整理中</span>
                      ) : null
                    }
                  />
                ) : null}
                {onOpenSettings ? (
                  <MenuRow
                    icon={Settings}
                    label="通用设置"
                    hint="账号、内容偏好与开关"
                    onClick={closeAnd(onOpenSettings)}
                  />
                ) : null}

                <GroupLabel>对话技能</GroupLabel>
                <button
                  type="button"
                  aria-expanded={skillExpanded}
                  onClick={() => setSkillExpanded((value) => !value)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-primary/8"
                >
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                    <FolderCog className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground">对话技能</span>
                    <span className="block truncate text-xs text-primary">
                      {currentSkillName}
                      {usingCustomSkill && skillFileCount > 0
                        ? ` · ${skillFileCount} 个规则文件`
                      : ""}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition",
                      skillExpanded && "rotate-180",
                    )}
                  />
                </button>

                {skillExpanded ? (
                  <div className="mt-1 rounded-xl border border-border/70 bg-secondary/30 p-1.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={busy || !onImportSkillFiles}
                        onClick={() => folderInputRef.current?.click()}
                        title="上传包含规则文件的技能文件夹"
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-1.5 py-1.5 text-[11px] font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                      >
                        <FolderUp className="h-3 w-3" />
                        文件夹
                      </button>
                      <button
                        type="button"
                        disabled={busy || !onImportSkillFile}
                        onClick={() => fileInputRef.current?.click()}
                        title="导入 zip / json / md / txt"
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-card px-1.5 py-1.5 text-[11px] font-medium text-foreground transition hover:border-primary/35 disabled:opacity-50"
                      >
                        <Upload className="h-3 w-3" />
                        压缩包
                      </button>
                      <button
                        type="button"
                        disabled={busy || !onExportSkill}
                        onClick={() => void runAction(onExportSkill)}
                        title="导出当前技能"
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-card px-1.5 py-1.5 text-[11px] font-medium text-foreground transition hover:border-primary/35 disabled:opacity-50"
                      >
                        <Download className="h-3 w-3" />
                        导出
                      </button>
                    </div>
                    <input
                      ref={folderInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(event) => void handleFolder(event)}
                      {...({ webkitdirectory: "", directory: "" } as InputHTMLAttributes<HTMLInputElement>)}
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".zip,.json,.md,.txt"
                      className="hidden"
                      onChange={(event) => void handleFile(event)}
                    />

                    <div className="mt-1.5 space-y-0.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction(() => onSwitchSkillPack?.(builtinId))}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-primary/8 disabled:opacity-50",
                          !activeSkillId && "bg-primary/10",
                        )}
                      >
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                          <Sparkles className="h-3 w-3" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                          {builtinName}
                        </span>
                        {!activeSkillId ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                        ) : null}
                      </button>

                      {skillLibrary.map((entry) => {
                        const active = entry.id === activeSkillId
                        return (
                          <div
                            key={entry.id}
                            className={cn(
                              "group flex items-center gap-1 rounded-lg pr-0.5 transition hover:bg-primary/8",
                              active && "bg-primary/10",
                            )}
                          >
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(() => onSwitchSkillPack?.(entry.id))
                              }
                              title={entry.pack.description || ""}
                              className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1.5 text-left disabled:opacity-50"
                            >
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                                <FolderCog className="h-3 w-3" />
                              </span>
                              <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                                {entry.pack.skillName}
                              </span>
                              {active ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                              ) : null}
                            </button>
                            <button
                              type="button"
                              disabled={busy || !onDeleteSkill}
                              onClick={() =>
                                void runAction(() => onDeleteSkill?.(entry.id))
                              }
                              aria-label={`删除${entry.pack.skillName}`}
                              title="删除技能"
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-60 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 disabled:opacity-30"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )
                      })}

                      {!skillLibrary.length ? (
                        <p className="px-2 py-3 text-center text-[11px] leading-relaxed text-muted-foreground">
                          暂无自定义技能，可上传包含规则文件的技能文件夹。
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/70 pt-1.5">
                      <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                        {busy ? "正在处理…" : skillActionMessage || "技能只对当前会话生效"}
                      </span>
                      <button
                        type="button"
                        disabled={busy || !onResetSkill || !activeSkillId}
                        onClick={() => void runAction(onResetSkill)}
                        className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary disabled:opacity-40"
                      >
                        <RotateCcw className="h-3 w-3" />
                        恢复内置
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {needsRhLogin && (
          <div className="flex flex-col gap-1.5 rounded-2xl border border-primary/25 bg-primary/10 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-foreground">
              请先登录后再上传参考图或生成
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => redirectToRhLogin()}
                className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:shadow-[var(--focus-ring)]"
              >
                登录
              </button>
              <button
                type="button"
                onClick={onDismissLoginBanner}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground"
              >
                关闭
              </button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={adminHelpOpen} onOpenChange={setAdminHelpOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <HelpCircle className="h-4 w-4 text-primary" />
              管理员模式是什么？
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              一把全站通用的锁：输对唯一的管理员密码就解锁，解锁状态跟随你的登录账号。
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-xs leading-relaxed text-card-foreground">
            <li className="rounded-xl bg-secondary/60 px-3 py-2">
              <span className="font-medium text-primary">怎么解锁</span>
              ：点左边的彩虹「管理员」按钮输密码。解锁跟随账号——刷新页面、换设备登录都保持解锁，直到手动退出。
            </li>
            <li className="rounded-xl bg-secondary/60 px-3 py-2">
              <span className="font-medium text-primary">数值保护解锁</span>
              ：解锁后，她的状态面板里好感 / 依赖 / 堕落 / 敏感点数值和「重置这段关系」都能自由调整。
            </li>
            <li className="rounded-xl bg-secondary/60 px-3 py-2">
              <span className="font-medium text-primary">新建角色卡</span>
              ：角色管理页的「新建角色」是管理员功能，解锁后才能创建新角色。
            </li>
            <li className="rounded-xl bg-secondary/60 px-3 py-2">
              <span className="font-medium text-primary">角色参考图</span>
              ：给角色卡绑定一张专属形象图，用她开聊天后发 /image 返图就以这张图为底。系统已预制默认形象图，顶部三横线菜单里的「返图参考图」即可直接查看或更换，不需要解锁。
            </li>
            <li className="rounded-xl bg-secondary/60 px-3 py-2">
              <span className="font-medium text-primary">重新上锁</span>
              ：管理员面板底部「退出管理员模式」，全账号一起锁回。
            </li>
          </ul>
        </DialogContent>
      </Dialog>
    </header>
  )
}
