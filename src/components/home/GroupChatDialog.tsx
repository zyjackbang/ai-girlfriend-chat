import { Users } from "lucide-react"
import type { GirlfriendPersona } from "@/lib/personas"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn, thumbUrl } from "@/lib/utils"

type GroupChatDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 当前会话的群聊开关（groupChatOn） */
  enabled: boolean
  /** 主角（当前会话的她/他）：选择辅助角色时排除 */
  mainPersonaName: string
  /** 已进群的辅助角色快照（没选过 = undefined） */
  aux?: GirlfriendPersona | null
  /** 角色库全量（网格单选来源） */
  personas: GirlfriendPersona[]
  onToggle: (on: boolean) => void
  onPickAux: (persona: GirlfriendPersona) => void
  onRemoveAux: () => void
}

/** 实验性群聊设置：开关 + 从角色库拉一个辅助角色进群（换人 / 移出）+ 玩法说明。
 *  开/关与选人即时持久化（由 useHome 写进会话，随账号云同步）。 */
export function GroupChatDialog({
  open,
  onOpenChange,
  enabled,
  mainPersonaName,
  aux,
  personas,
  onToggle,
  onPickAux,
  onRemoveAux,
}: GroupChatDialogProps) {
  const candidates = personas.filter(
    (p) => (p.name || "").trim() !== mainPersonaName.trim(),
  )
  const auxName = aux?.name?.trim() || ""

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86dvh] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-primary" />
            群聊
            <span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              实验
            </span>
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            在当前对话里再拉一个角色进群：{mainPersonaName || "主角"}
            照常回你，TA 看时机自然插话，三个人一起聊。
          </DialogDescription>
        </DialogHeader>

        {/* 总开关 */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-secondary/40 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">开启群聊</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {enabled
                ? auxName
                  ? `群成员：你 + ${mainPersonaName || "主角"} + ${auxName}`
                  : "再选一位角色进群就能开聊"
                : "关闭后回到两个人的对话，历史消息不受影响"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="开启群聊"
            onClick={() => onToggle(!enabled)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition focus-visible:shadow-[var(--focus-ring)]",
              enabled
                ? "border-primary/50 bg-primary"
                : "border-border bg-secondary",
            )}
          >
            <span
              className={cn(
                "pointer-events-none inline-flex h-5 w-5 items-center justify-center rounded-full bg-card shadow-sm transition-transform",
                enabled ? "translate-x-[1.35rem]" : "translate-x-0.5",
              )}
            />
          </button>
        </div>

        {enabled ? (
          <>
            {/* 当前在群的辅助角色 */}
            {aux ? (
              <div className="flex items-center gap-3 rounded-xl border border-primary/35 bg-primary/5 px-3 py-2.5">
                {aux.avatarUrl ? (
                  <img
                    src={thumbUrl(aux.avatarUrl, 120)}
                    alt={`${auxName}的头像`}
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 shrink-0 rounded-xl border border-primary/25 object-cover shadow-sm"
                  />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-base font-semibold text-primary">
                    {(auxName || "友").slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {auxName}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      在群里
                    </span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {aux.basic?.trim() || "（这个角色卡没写基础设定）"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRemoveAux}
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground shadow-sm transition hover:border-destructive/50 hover:text-destructive focus-visible:shadow-[var(--focus-ring)]"
                >
                  移出群聊
                </button>
              </div>
            ) : null}

            {/* 角色库网格单选（排除主角）：点一下 = 拉进群 / 换人 */}
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                {aux ? "换一位进群（点选即替换）" : "从角色库选一位拉进群"}
              </p>
              {candidates.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-secondary/30 px-3 py-4 text-center text-xs leading-relaxed text-muted-foreground">
                  角色库里还没有别的角色。
                  <br />
                  先去「角色卡管理」新建或导入一位，再回来拉 TA 进群。
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {candidates.map((p) => {
                    const name = p.name?.trim() || "未命名"
                    const selected = !!aux && name === auxName
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={selected}
                        title={selected ? `${name}（已在群里）` : `拉${name}进群`}
                        onClick={() => onPickAux(p)}
                        className={cn(
                          "group flex flex-col items-center gap-1.5 rounded-xl border bg-card px-2 py-2.5 shadow-sm transition focus-visible:shadow-[var(--focus-ring)]",
                          selected
                            ? "border-primary ring-2 ring-primary/35"
                            : "border-border/80 hover:border-primary/45 hover:shadow-md",
                        )}
                      >
                        <span className="relative">
                          {p.avatarUrl ? (
                            <img
                              src={thumbUrl(p.avatarUrl, 120)}
                              alt={name}
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-12 rounded-full border border-border/70 object-cover"
                            />
                          ) : (
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
                              {name.slice(0, 1)}
                            </span>
                          )}
                          {selected ? (
                            <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                              <svg
                                viewBox="0 0 12 12"
                                className="h-2.5 w-2.5"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden
                              >
                                <path d="M2.5 6.5 5 9l4.5-6" />
                              </svg>
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            "w-full truncate text-center text-xs font-medium",
                            selected ? "text-primary" : "text-foreground",
                          )}
                        >
                          {name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}

        {/* 玩法说明 */}
        <section className="rounded-xl border border-border/70 bg-secondary/30 px-3 py-2.5">
          <p className="text-xs font-semibold text-foreground">怎么玩</p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted-foreground">
            <li>
              · 节奏：{mainPersonaName || "主角"}每轮必回；辅助角色只在接得住话头时插话（每次最多
              2-3 条短消息），连着插话 2 轮会歇 1 轮，不会刷屏。
            </li>
            <li>
              · 点名：消息里打 <span className="font-mono text-primary">@</span>
              会弹出在场角色快捷选择。@辅助角色 = TA 这轮必回；@主角 = 辅助角色这轮不出声。
            </li>
            <li>
              · 辅助角色读同一份长期记忆和角色卡设定，说话用自己的音色朗读；TA
              不接好感度状态面板（实验性范围）。
            </li>
            <li>
              · 费用：开启后每轮最多多一次模型调用（辅助角色插话时），按所选模型正常计费；
              TA 选择沉默的轮次也会产生一次轻量调用。
            </li>
            <li>· 进群的是角色卡快照：之后改角色库原卡不影响进行中的群，重新点选即可更新。</li>
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  )
}
