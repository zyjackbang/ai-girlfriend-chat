import { useRef, useState } from "react"
import {
  FileJson,
  ImageUp,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from "lucide-react"
import { AvatarWithFallback } from "@/components/personas/AvatarWithFallback"
import { VoiceIdentitySection } from "@/components/personas/VoiceIdentitySection"
import { WorldBookSection } from "@/components/personas/WorldBookSection"
import type { PersonasLogic } from "@/pages/Personas/usePersonas"
import { cn } from "@/lib/utils"

/**
 * 角色编辑面板：设定文本 + JSON 双页签、头像（站内持久化 / 过期重传）、
 * 语音身份区、世界书区、字数上限与同名提示、保存 / 清除。
 */
export function PersonaEditor({ p }: { p: PersonasLogic }) {
  const avatarRef = useRef<HTMLInputElement | null>(null)
  const jsonFileRef = useRef<HTMLInputElement | null>(null)
  const [tab, setTab] = useState<"text" | "json">("text")
  const [jsonText, setJsonText] = useState("")
  const [jsonError, setJsonError] = useState("")
  const [jsonOk, setJsonOk] = useState("")

  if (!p.editorOpen) return null

  const pickTab = (next: "text" | "json") => setTab(next)

  return (
    <section
      aria-label="编辑角色"
      className="animate-in fade-in slide-in-from-bottom-4 rounded-3xl border border-border bg-card p-4 shadow-lg duration-500"
    >
      <div className="flex items-center gap-2">
        <h2 className="flex items-center gap-1.5 text-base font-semibold text-foreground">
          <Sparkles className="h-4 w-4 text-primary" />
          新建 / 编辑角色
        </h2>
        <button
          type="button"
          onClick={p.closeEditor}
          aria-label="关闭编辑"
          className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-start gap-3">
            <div
              role="button"
              tabIndex={0}
              onClick={() => avatarRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") avatarRef.current?.click()
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const f = e.dataTransfer.files?.[0]
                if (f) void p.uploadDraftAvatar(f)
              }}
              title="点击或拖入图片上传头像（自动压缩为站内永久图）"
              className="relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-dashed border-border bg-secondary/40 shadow-sm transition hover:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
            >
              <AvatarWithFallback
                src={p.draft.avatarUrl || undefined}
                alt="角色头像"
                className="h-full w-full"
                brokenHint="头像失效，点此重传"
              />
              {p.avatarBusy ? (
                <span className="absolute inset-0 flex items-center justify-center bg-card/70">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </span>
              ) : (
                <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-card/90 px-1.5 py-0.5 text-xs text-muted-foreground shadow-sm backdrop-blur-sm">
                  <ImageUp className="h-3 w-3" />
                </span>
              )}
            </div>
            <input
              ref={avatarRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ""
                if (f) void p.uploadDraftAvatar(f)
              }}
            />
            <label className="min-w-0 flex-1 text-xs font-medium text-foreground">
              角色名
              <input
                value={p.draft.name}
                maxLength={20}
                onChange={(e) => p.setDraftField("name", e.target.value)}
                placeholder="不填会自动叫「无名恋人」"
                className="mt-1 w-full rounded-xl border border-border bg-background/80 px-2.5 py-2 text-sm text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
              />
              <span className="mt-1 block font-normal text-muted-foreground">
                头像存成站内永久图，外链签名过期也不怕破图
              </span>
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground">性别</span>
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="角色性别"
            >
              {(
                [
                  { key: "female", label: "♀ 女生" },
                  { key: "male", label: "♂ 男生" },
                ] as const
              ).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  aria-pressed={p.draft.gender === g.key}
                  onClick={() => p.setDraftField("gender", g.key)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs shadow-sm transition focus-visible:shadow-[var(--focus-ring)]",
                    p.draft.gender === g.key
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {g.label}
                </button>
              ))}
              <span className="ml-1 text-xs text-muted-foreground">
                男生角色会使用对应的男性模板（人称与亲密场景规范）
              </span>
            </div>
          </div>

          {p.nameConflict ? (
            <p className="rounded-xl bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              已有同名角色但设定不同，保存会替换旧的那一份
            </p>
          ) : null}

          <div
            className="flex items-center gap-1"
            role="tablist"
            aria-label="录入方式"
          >
            {(
              [
                { key: "text", label: "手动设定" },
                { key: "json", label: "JSON 导入" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => pickTab(t.key)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs shadow-sm transition focus-visible:shadow-[var(--focus-ring)]",
                  tab === t.key
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "text" ? (
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-foreground">
                基础设定（必填，她的人设一句话）
                <textarea
                  value={p.draft.basic}
                  rows={3}
                  onChange={(e) => p.setDraftField("basic", e.target.value)}
                  placeholder="例如：24 岁插画师，外冷内热，喜欢深夜电台和手冲咖啡"
                  className="mt-1 w-full resize-none rounded-xl border border-border bg-background/80 px-2.5 py-2 text-sm leading-relaxed text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
                />
              </label>
              <label className="text-xs font-medium text-foreground">
                详细设定（性格、经历、说话习惯…）
                <textarea
                  value={p.draft.detail}
                  rows={4}
                  onChange={(e) => p.setDraftField("detail", e.target.value)}
                  placeholder="越细她演得越像：爱好、雷点、和你之间的关系…"
                  className="mt-1 w-full resize-none rounded-xl border border-border bg-background/80 px-2.5 py-2 text-sm leading-relaxed text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
                />
              </label>
              <label className="text-xs font-medium text-foreground">
                台词示例（她平时怎么说话）
                <textarea
                  value={p.draft.example}
                  rows={3}
                  onChange={(e) => p.setDraftField("example", e.target.value)}
                  placeholder="「今天也辛苦啦，先抱一下再说话。」"
                  className="mt-1 w-full resize-none rounded-xl border border-border bg-background/80 px-2.5 py-2 text-sm leading-relaxed text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
                />
              </label>
              <label className="text-xs font-medium text-foreground">
                周围人物 NPC（一行一个，建议「名字：设定」）
                <textarea
                  value={p.draft.npcsText}
                  rows={3}
                  onChange={(e) => p.setDraftField("npcsText", e.target.value)}
                  placeholder={"例如：\n小雨：她的室友，关系很好，周末常来家里一起打游戏\n王姐：她的上司，四十多岁，管得严但很照顾她"}
                  className="mt-1 w-full resize-none rounded-xl border border-border bg-background/80 px-2.5 py-2 text-sm leading-relaxed text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
                />
                <span className="mt-1 block font-normal text-muted-foreground">
                  她世界里的其他角色：聊天提到或情景需要时会按设定自然出场。
                  导入的角色卡带 NPC 设定（npc / 配角 / 其他角色等字段）时会自动填进来
                </span>
              </label>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <textarea
                value={jsonText}
                rows={7}
                onChange={(e) => {
                  setJsonText(e.target.value)
                  setJsonError("")
                  setJsonOk("")
                }}
                placeholder='粘贴本站导出的角色 JSON，或酒馆角色卡的 JSON（description/personality/first_mes/character_book 等字段自动识别）；单独一本世界书 JSON 也可以直接粘贴'
                className="w-full resize-none rounded-xl border border-border bg-background/80 px-2.5 py-2 font-mono text-xs leading-relaxed text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
              />
              {jsonError ? (
                <p className="text-xs text-destructive">{jsonError}</p>
              ) : null}
              {jsonOk ? <p className="text-xs text-primary">{jsonOk}</p> : null}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const r = p.applyJsonToForm(jsonText)
                    setJsonError(r.error || "")
                    setJsonOk(
                      r.error ? "" : r.ok || "已填入左侧表单，确认后保存",
                    )
                    if (r.error) setTab("text")
                  }}
                  disabled={!jsonText.trim()}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary disabled:opacity-50 focus-visible:shadow-[var(--focus-ring)]"
                >
                  <Wand2 className="h-3 w-3" />
                  解析并填入表单
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJsonOk("")
                    const err = p.importPersonaText(jsonText)
                    setJsonError(err || "已导入角色库")
                  }}
                  disabled={!jsonText.trim()}
                  className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 disabled:opacity-50 focus-visible:shadow-[var(--focus-ring)]"
                >
                  <FileJson className="h-3 w-3" />
                  解析并直接入库
                </button>
                <button
                  type="button"
                  onClick={() => jsonFileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
                >
                  <ImageUp className="h-3 w-3" />
                  选角色卡文件
                </button>
                <input
                  ref={jsonFileRef}
                  type="file"
                  accept=".json,.png,application/json,image/png"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ""
                    if (!f) return
                    setJsonOk("")
                    setJsonError("")
                    // PNG 卡：图本身压成头像 + 内嵌世界书全部信息填入表单
                    const r = await p.applyFileToForm(f)
                    if (r.error) {
                      setJsonError(r.error)
                    } else {
                      setJsonOk(r.ok || "已填入表单，确认后保存")
                      setTab("text")
                    }
                  }}
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                本站导出的 JSON、整库备份、酒馆角色卡（SillyTavern 的 JSON
                或内嵌数据的 PNG 图片）都能读；性格、场景、开场白会自动并进
                设定和聊天示例，卡里内嵌的世界书（character_book）也会一起带上。
                选 PNG 卡文件时，卡面图片会自动设为她的头像。单独的世界书文件
                粘贴后选「解析并填入表单」即可挂到当前角色。
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 border-t border-border/60 pt-2">
            <span className="text-xs text-muted-foreground">
              {p.totalChars.toLocaleString("zh-CN")} 字
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  p.setDraftField("name", "")
                  p.setDraftField("gender", "female")
                  p.setDraftField("avatarUrl", "")
                  p.setDraftField("basic", "")
                  p.setDraftField("detail", "")
                  p.setDraftField("example", "")
                  p.setDraftField("voiceId", "")
                  p.setDraftField("toneNote", "")
                  p.setDraftField("npcsText", "")
                  p.clearDraftWorldBook()
                  setJsonText("")
                  setJsonError("")
                  setJsonOk("")
                }}
                className="rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-destructive/50 hover:text-destructive focus-visible:shadow-[var(--focus-ring)]"
              >
                清空
              </button>
              <button
                type="button"
                onClick={p.saveDraft}
                disabled={!p.canSave}
                className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:shadow-[var(--focus-ring)]"
              >
                保存到角色库
              </button>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <VoiceIdentitySection p={p} />
          <WorldBookSection p={p} />
        </div>
      </div>
    </section>
  )
}
