import { Sparkles } from "lucide-react"
import { PersonaCard } from "@/components/personas/PersonaCard"
import type { PersonasLogic } from "@/pages/Personas/usePersonas"

/** 角色卡片网格（搜索过滤 + 排序后），空态给新建引导 */
export function PersonaGrid({ p }: { p: PersonasLogic }) {
  if (!p.visiblePersonas.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card/70 px-6 py-12 text-center shadow-md">
        <span className="icon-accent-bg inline-flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm">
          <Sparkles className="h-5 w-5" />
        </span>
        <p className="text-sm font-medium text-foreground">
          {p.query ? `没有匹配「${p.query}」的角色` : "角色库还是空的"}
        </p>
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          {p.query
            ? "换个词试试，或清空搜索看全部角色"
            : "新建一个角色：写下她的设定、上传头像、绑定音色与气质，然后带她开聊"}
        </p>
        {p.query ? (
          <button
            type="button"
            onClick={() => p.setQuery("")}
            className="rounded-full border border-border bg-secondary/70 px-3 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/35 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
          >
            清空搜索
          </button>
        ) : (
          <button
            type="button"
            onClick={p.openCreate}
            className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:shadow-[var(--focus-ring)]"
          >
            新建第一个角色
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {p.visiblePersonas.map((persona) => (
        <PersonaCard key={`${persona.name}-${persona.savedAt ?? 0}`} persona={persona} p={p} />
      ))}
    </div>
  )
}
