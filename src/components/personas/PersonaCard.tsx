import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Download,
  MessageCircleHeart,
  Pencil,
  Pin,
  Trash2,
  Users,
} from "lucide-react"
import { AvatarWithFallback } from "@/components/personas/AvatarWithFallback"
import type { PersonasLogic } from "@/pages/Personas/usePersonas"
import {
  PRESET_SAVED_AT,
  daysSince,
  friendlyDay,
  personaVoiceLabel,
  type GirlfriendPersona,
} from "@/lib/personas"
import { cn } from "@/lib/utils"

function firstClause(note: string): string {
  return note.split(/[，。,、;；\n]/)[0]?.trim() || note.trim()
}

/** 角色卡片：头像大图 + 名字 + 简介 + 语音身份小标 + 操作行 */
export function PersonaCard({
  persona,
  p,
}: {
  persona: GirlfriendPersona
  p: PersonasLogic
}) {
  const isPreset = persona.savedAt === PRESET_SAVED_AT
  const voiceLabel = personaVoiceLabel(persona)
  const toneFirst = persona.voiceIdentity?.toneNote
    ? firstClause(persona.voiceIdentity.toneNote)
    : ""
  const memDay = persona.firstUsedAt ?? persona.savedAt
  return (
    <article className="group flex animate-in flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-md transition duration-300 hover:shadow-lg focus-within:shadow-lg">
      <div className="relative h-36 w-full overflow-hidden bg-secondary/60">
        <AvatarWithFallback
          src={persona.avatarUrl}
          alt={`${persona.name}的头像`}
          className="h-full w-full"
          brokenHint="头像过期了，编辑里可重传"
        />
        {isPreset ? (
          <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground shadow-md">
            内置
          </span>
        ) : null}
        {persona.pinned ? (
          <span className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-full bg-card/90 px-2 py-0.5 text-xs text-primary shadow-sm backdrop-blur-sm">
            <Pin className="h-3 w-3" />
            置顶
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h3 className="flex items-center gap-1 text-sm font-semibold text-foreground">
          <span className="truncate">{persona.name || "未命名"}</span>
          {persona.gender === "male" ? (
            <span
              title="男生角色"
              className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-1.5 text-xs leading-4 text-primary"
            >
              ♂
            </span>
          ) : null}
        </h3>
        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {persona.basic}
        </p>
        {persona.voiceIdentity?.voiceId || toneFirst ? (
          <span className="inline-flex w-fit max-w-full items-center gap-1 truncate rounded-full border border-dashed border-primary/40 px-2 py-0.5 text-xs text-primary">
            <span className="shrink-0">{voiceLabel}</span>
            {toneFirst ? (
              <span className="min-w-0 truncate text-muted-foreground">
                · {toneFirst}
              </span>
            ) : null}
          </span>
        ) : null}
        {persona.worldBook?.entries?.length || persona.npcs?.length ? (
          <span className="flex flex-wrap gap-1">
            {persona.worldBook?.entries?.length ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-xs text-muted-foreground">
                <BookOpen className="h-3 w-3 shrink-0 text-primary" />
                世界书 · {persona.worldBook.entries.length} 条
              </span>
            ) : null}
            {persona.npcs?.length ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-xs text-muted-foreground">
                <Users className="h-3 w-3 shrink-0 text-primary" />
                NPC · {persona.npcs.length} 名
              </span>
            ) : null}
          </span>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {persona.usedCount ? `聊过 ${persona.usedCount} 次` : "还没聊过"}
          {persona.lastUsedAt ? ` · ${friendlyDay(persona.lastUsedAt)}聊过` : ""}
          {memDay ? ` · 认识第${daysSince(memDay)}天` : ""}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1.5">
          <button
            type="button"
            onClick={() => p.startChatWith(persona)}
            title="回到聊天页，用这个角色开一段对话"
            className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:shadow-[var(--focus-ring)]"
          >
            <MessageCircleHeart className="h-3.5 w-3.5" />
            用她开聊
          </button>
          <button
            type="button"
            onClick={() => p.openEdit(persona)}
            title="编辑设定与语音身份"
            aria-label="编辑角色"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              persona.savedAt != null && p.togglePin(persona.savedAt)
            }
            title={persona.pinned ? "取消置顶" : "置顶常用角色"}
            aria-label="置顶角色"
            className={cn(
              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background/60 transition hover:border-primary hover:text-primary focus-visible:shadow-[var(--focus-ring)]",
              persona.pinned
                ? "text-primary"
                : "text-muted-foreground",
            )}
          >
            {persona.pinned ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => p.exportOne(persona)}
            title="导出为 JSON 文件"
            aria-label="导出角色"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              persona.savedAt != null && p.deletePersona(persona.savedAt)
            }
            title={
              isPreset
                ? "移除内置角色（不需要密码，顶部「恢复内置角色」可随时找回）"
                : "从角色库删除"
            }
            aria-label="删除角色"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground transition hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive focus-visible:shadow-[var(--focus-ring)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  )
}
