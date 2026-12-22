import { useState } from "react"
import { Bookmark, Plus, Sparkles, Trash2, X } from "lucide-react"

export type MemoryLine = {
  /** user=你说的，assistant=她说的 */
  role: "user" | "assistant"
  text: string
  /** 发生时刻（毫秒时间戳；短期记忆列表显示用） */
  time?: number
}

export type GirlMemoryView = {
  /** 长期记忆卡（更早聊天压缩存档的要点，事件带发生时间） */
  longTerm: string
  /** 短期重点摘要（每轮回复前自动整理的【近期】要点） */
  shortSummary?: string
  /** 当前情景锚点（她此刻在哪、在做什么） */
  scene: string
  /** 短期记忆：随每轮请求带上的近期对话原文 */
  shortTerm: MemoryLine[]
  /** 已被压进长期记忆卡的消息条数 */
  summarizedCount: number
}

/** 短期记忆行的时间：今天只显示时分，更早的带上月/日 */
function fmtLineTime(ts?: number): string {
  if (typeof ts !== "number" || !ts) return ""
  const d = new Date(ts)
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
  const now = new Date()
  return d.toDateString() === now.toDateString()
    ? hm
    : `${d.getMonth() + 1}/${d.getDate()} ${hm}`
}

/**
 * 她的记忆构成（嵌在「她的状态与记忆」面板的「记忆」页卡里）：
 * 长期记忆（压缩存档要点，事件带发生时间）+ 当前情景锚点 + 短期记忆。
 * 传入 onLongTermSave 时长期记忆可管理：逐条删除 / 手动补条 / 全文编辑 / 清空，
 * 保存即生效（她下一轮回复就按改后的记）。
 */
export function GirlMemoryContent({
  personaName,
  memory,
  onLongTermSave,
}: {
  personaName?: string
  memory: GirlMemoryView | null
  onLongTermSave?: (text: string) => void
}) {
  const who = personaName?.trim() || "她"
  const shortTerm = memory?.shortTerm ?? []
  const longTerm = memory?.longTerm ?? ""

  // 管理态：全文编辑开关 / 编辑缓冲 / 补一条输入
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState("")
  const [addText, setAddText] = useState("")

  const manageable = !!onLongTermSave
  const rawLines = longTerm.split("\n")
  // 非空行 → 原始行号（删除按原始行号过滤，保留段落空行结构）
  const entries: { rawIndex: number; text: string }[] = []
  rawLines.forEach((line, i) => {
    if (line.trim()) entries.push({ rawIndex: i, text: line.trim() })
  })

  const deleteEntry = (rawIndex: number) => {
    if (!onLongTermSave) return
    onLongTermSave(
      rawLines
        .filter((_, i) => i !== rawIndex)
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    )
  }

  const addEntry = () => {
    const t = addText.trim()
    if (!t || !onLongTermSave) return
    onLongTermSave(longTerm.trim() ? `${longTerm.trim()}\n${t}` : t)
    setAddText("")
  }

  const startEdit = () => {
    setEditText(longTerm)
    setEditing(true)
  }

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-muted-foreground">
        这是{who}
        此刻脑子里记着的东西——长期记忆是更早聊天压缩成的要点（一行一条、每件事都带发生时间），短期记忆是最近原样带着的对话。
        {manageable ? "长期记忆可以直接管理：删掉不想让她记的、补上她该记的。" : ""}
      </p>

      {/* 长期记忆卡 */}
      <section className="rounded-2xl border border-border/70 bg-secondary/25 p-3 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-card-foreground">
          <Bookmark className="h-3.5 w-3.5 text-primary" />
          长期记忆
          {memory && memory.summarizedCount > 0 ? (
            <span className="ml-auto font-normal text-muted-foreground">
              已存档 {memory.summarizedCount} 条
            </span>
          ) : null}
        </h3>

        {editing ? (
          <div className="mt-2 space-y-2">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={8}
              className="w-full resize-y rounded-xl border border-border bg-background p-2 text-xs leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:shadow-[var(--focus-ring)]"
              placeholder="一行一条记忆；事件建议带时间开头，如「9月18日晚上 一起看了电影」"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition hover:text-foreground"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onLongTermSave?.(editText)
                  setEditing(false)
                }}
                className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                保存
              </button>
            </div>
          </div>
        ) : entries.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {entries.map((entry) => (
              <li
                key={entry.rawIndex}
                className="group flex items-start gap-2 text-xs leading-relaxed"
              >
                <span className="min-w-0 flex-1 break-words whitespace-pre-wrap text-muted-foreground">
                  {entry.text}
                </span>
                {manageable ? (
                  <button
                    type="button"
                    title="让她忘掉这条"
                    aria-label="删除这条记忆"
                    onClick={() => deleteEntry(entry.rawIndex)}
                    className="mt-0.5 shrink-0 rounded-full p-0.5 text-muted-foreground/50 transition hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground/70">
            还没有长期记忆——聊得够久后，更早的对话会自动压缩成带时间的要点存进来。
          </p>
        )}

        {manageable && !editing ? (
          <div className="mt-2.5 space-y-2 border-t border-border/50 pt-2.5">
            <div className="flex items-center gap-1.5">
              <input
                value={addText}
                onChange={(e) => setAddText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) addEntry()
                }}
                placeholder={`补一条她该记住的事（建议带时间）`}
                className="min-w-0 flex-1 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-primary focus-visible:shadow-[var(--focus-ring)]"
              />
              <button
                type="button"
                title="添加这条记忆"
                aria-label="添加记忆"
                disabled={!addText.trim()}
                onClick={addEntry}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={startEdit}
                className="text-primary underline decoration-primary/40 decoration-dashed underline-offset-2 transition hover:text-primary/80"
              >
                编辑全文
              </button>
              {entries.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onLongTermSave?.("")}
                  className="inline-flex items-center gap-1 text-muted-foreground transition hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                  清空长期记忆
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* 当前情景锚点 */}
      <section className="rounded-2xl border border-border/70 bg-secondary/25 p-3 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-card-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          当前情景
        </h3>
        {memory?.scene ? (
          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
            {memory.scene}
          </p>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground/70">
            还没有情景锚点——她开口后会记下此刻在哪、在做什么，下轮接着演。
          </p>
        )}
      </section>

      {/* 短期记忆 */}
      <section className="rounded-2xl border border-border/70 bg-secondary/25 p-3 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-card-foreground">
          短期记忆
          <span className="ml-auto font-normal text-muted-foreground">
            近期 {shortTerm.length} 条
          </span>
        </h3>
        {memory?.shortSummary ? (
          <div className="mt-2 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
            <p className="text-[11px] font-medium text-primary">
              本轮重点（每轮回复前自动总结）
            </p>
            <p className="mt-1 break-words whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
              {memory.shortSummary}
            </p>
          </div>
        ) : null}
        <p className="mt-2 text-[11px] font-medium text-muted-foreground/70">
          原文记录
        </p>
        {shortTerm.length > 0 ? (
          <ul className="mt-1.5 space-y-1.5">
            {shortTerm.map((line, i) => (
              <li key={i} className="flex gap-2 text-xs leading-relaxed">
                {line.time ? (
                  <span className="shrink-0 tabular-nums text-muted-foreground/50">
                    {fmtLineTime(line.time)}
                  </span>
                ) : null}
                <span
                  className={
                    line.role === "user"
                      ? "shrink-0 font-medium text-primary"
                      : "shrink-0 font-medium text-muted-foreground"
                  }
                >
                  {line.role === "user" ? "你" : who}
                </span>
                <span className="min-w-0 break-words text-muted-foreground">
                  {line.text}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground/70">
            短期记忆是空的——这个对话还没有内容。
          </p>
        )}
      </section>
    </div>
  )
}
