import { useRef, useState } from "react"
import {
  BookOpen,
  ChevronDown,
  Download,
  FileJson,
  Plus,
  Trash2,
} from "lucide-react"
import type { PersonasLogic } from "@/pages/Personas/usePersonas"
import type { GirlfriendPersona, WorldBookEntry } from "@/lib/personas"
import { cn } from "@/lib/utils"

/** 单条条目的编辑行：触发词用本地文本态编辑（逗号分隔），变更时解析回数组 */
function WorldBookEntryRow({
  entry,
  expanded,
  onToggleExpand,
  onUpdate,
  onDelete,
}: {
  entry: WorldBookEntry
  expanded: boolean
  onToggleExpand: () => void
  onUpdate: (patch: Partial<WorldBookEntry>) => void
  onDelete: () => void
}) {
  const [keysText, setKeysText] = useState(entry.keys.join(", "))
  const [secText, setSecText] = useState(entry.secondaryKeys.join(", "))
  const parseKeys = (text: string) =>
    text
      .split(/[,，]/)
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 30)

  const title = entry.comment.trim() || entry.keys[0] || "未命名条目"
  return (
    <div
      className={cn(
        "rounded-2xl border bg-card/70 shadow-sm transition",
        entry.enabled ? "border-border" : "border-border/50 opacity-70",
      )}
    >
      <div className="flex items-center gap-1.5 px-2.5 py-2">
        <button
          type="button"
          role="switch"
          aria-checked={entry.enabled}
          aria-label={entry.enabled ? "停用条目" : "启用条目"}
          title={entry.enabled ? "点击停用（保留数据但不注入）" : "点击启用"}
          onClick={() => onUpdate({ enabled: !entry.enabled })}
          className={cn(
            "relative h-4 w-7 shrink-0 rounded-full transition focus-visible:shadow-[var(--focus-ring)]",
            entry.enabled ? "bg-primary" : "bg-muted-foreground/30",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 h-3 w-3 rounded-full bg-card shadow transition-all",
              entry.enabled ? "left-3.5" : "left-0.5",
            )}
          />
        </button>
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          aria-expanded={expanded}
        >
          <span className="truncate text-xs font-medium text-foreground">
            {title}
          </span>
          <span className="flex shrink-0 flex-wrap items-center gap-1">
            {entry.constant ? (
              <span className="rounded-full bg-primary/15 px-1.5 py-px text-xs text-primary">
                常驻
              </span>
            ) : (
              <span className="rounded-full border border-border px-1.5 py-px text-xs text-muted-foreground">
                触发 {entry.keys.length} 词
              </span>
            )}
            {entry.position === "after_char" ? (
              <span className="rounded-full border border-border px-1.5 py-px text-xs text-muted-foreground">
                定义后
              </span>
            ) : null}
          </span>
          <ChevronDown
            className={cn(
              "ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
              expanded && "rotate-180",
            )}
          />
        </button>
      </div>

      {expanded ? (
        <div className="flex flex-col gap-2 border-t border-border/60 px-2.5 py-2.5">
          <label className="text-xs text-muted-foreground">
            条目名（列表里显示，不影响注入内容）
            <input
              value={entry.comment}
              maxLength={100}
              onChange={(e) => onUpdate({ comment: e.target.value })}
              placeholder="例如：她的公寓 / 大学社团"
              className="mt-0.5 w-full rounded-xl border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
            />
          </label>
          <label className="text-xs text-muted-foreground">
            触发词（逗号分隔，聊天里出现任一词就注入这条设定）
            <input
              value={keysText}
              onChange={(e) => {
                setKeysText(e.target.value)
                onUpdate({ keys: parseKeys(e.target.value) })
              }}
              placeholder="例如：公寓, 你家, 住处"
              className="mt-0.5 w-full rounded-xl border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                {
                  key: "constant" as const,
                  label: "常驻注入",
                  hint: "不看触发词，每轮都带上",
                },
                {
                  key: "selective" as const,
                  label: "次级触发词",
                  hint: "要求主、次触发词同时命中才注入",
                },
                {
                  key: "caseSensitive" as const,
                  label: "大小写敏感",
                  hint: "英文触发词区分大小写",
                },
              ]
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                title={t.hint}
                onClick={() => onUpdate({ [t.key]: !entry[t.key] })}
                className={cn(
                  "rounded-full border px-2 py-0.5 transition focus-visible:shadow-[var(--focus-ring)]",
                  entry[t.key]
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          {entry.selective ? (
            <label className="text-xs text-muted-foreground">
              次级触发词（逗号分隔）
              <input
                value={secText}
                onChange={(e) => {
                  setSecText(e.target.value)
                  onUpdate({ secondaryKeys: parseKeys(e.target.value) })
                }}
                placeholder="例如：密码, 钥匙"
                className="mt-0.5 w-full rounded-xl border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
              />
            </label>
          ) : null}
          <label className="text-xs text-muted-foreground">
            设定正文（触发后注入她的提示词，单条最多 3000 字）
            <textarea
              value={entry.content}
              rows={4}
              maxLength={3000}
              onChange={(e) => onUpdate({ content: e.target.value })}
              placeholder="写清楚这条设定的事实与细节：地点、人物关系、物品、规则…"
              className="mt-0.5 w-full resize-y rounded-xl border border-border bg-background/80 px-2 py-1.5 text-xs leading-relaxed text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
            />
          </label>
          <div className="flex flex-wrap items-end gap-2 text-xs text-muted-foreground">
            <label>
              位置
              <select
                value={entry.position}
                onChange={(e) =>
                  onUpdate({
                    position:
                      e.target.value === "after_char"
                        ? "after_char"
                        : "before_char",
                  })
                }
                className="mt-0.5 block rounded-lg border border-border bg-background/80 px-1.5 py-1 text-xs text-foreground outline-none focus:border-primary/50"
              >
                <option value="before_char">角色定义前</option>
                <option value="after_char">角色定义后</option>
              </select>
            </label>
            <label>
              排序（小者优先）
              <input
                type="number"
                value={entry.order}
                min={-1000}
                max={10000}
                onChange={(e) =>
                  onUpdate({
                    order: Math.max(
                      -1000,
                      Math.min(10000, Number(e.target.value) || 0),
                    ),
                  })
                }
                className="mt-0.5 block w-20 rounded-lg border border-border bg-background/80 px-1.5 py-1 text-xs text-foreground outline-none focus:border-primary/50"
              />
            </label>
            <label>
              概率 %（100=必中）
              <input
                type="number"
                value={entry.probability}
                min={0}
                max={100}
                onChange={(e) =>
                  onUpdate({
                    probability: Math.max(
                      0,
                      Math.min(100, Number(e.target.value) || 0),
                    ),
                  })
                }
                className="mt-0.5 block w-20 rounded-lg border border-border bg-background/80 px-1.5 py-1 text-xs text-foreground outline-none focus:border-primary/50"
              />
            </label>
            <label>
              扫描深度（空=全书）
              <input
                type="number"
                value={entry.scanDepth ?? ""}
                min={1}
                max={50}
                placeholder="全书"
                onChange={(e) => {
                  const v = e.target.value.trim()
                  onUpdate({
                    scanDepth: v
                      ? Math.max(1, Math.min(50, Number(v) || 1))
                      : undefined,
                  })
                }}
                className="mt-0.5 block w-20 rounded-lg border border-border bg-background/80 px-1.5 py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
              />
            </label>
            <button
              type="button"
              onClick={onDelete}
              title="删除这条条目"
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-xs text-muted-foreground transition hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive focus-visible:shadow-[var(--focus-ring)]"
            >
              <Trash2 className="h-3 w-3" />
              删除条目
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/**
 * 世界书区块（角色编辑器右栏）：导入酒馆世界书 / 角色卡内嵌 character_book，
 * 逐条编辑触发词、常驻、位置、排序、概率与扫描深度；随角色保存后聊天时自动按触发词注入。
 */
export function WorldBookSection({ p }: { p: PersonasLogic }) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const book = p.draft.worldBook
  const entries = book?.entries ?? []
  const activeCount = entries.filter((e) => e.enabled !== false).length

  return (
    <section
      aria-label="世界书"
      className="rounded-3xl border border-border bg-secondary/30 p-3 shadow-sm"
    >
      <div className="flex items-center gap-1.5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <BookOpen className="h-4 w-4 text-primary" />
          世界书
        </h3>
        {entries.length ? (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">
            {entries.length} 条 · 启用 {activeCount}
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-1.5">
          {entries.length ? (
            <button
              type="button"
              onClick={() => {
                const err = p.exportWorldBook({
                  name: p.draft.name,
                  basic: "",
                  worldBook: book,
                } as GirlfriendPersona)
                setMsg(err ? { error: err } : { ok: "世界书已导出为 JSON 文件" })
              }}
              title="导出为独立世界书 JSON（酒馆 World Info 可直接导入）"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="导入世界书 JSON（酒馆世界书导出 / 角色卡 character_book 都认）"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2 py-1 text-xs text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
          >
            <FileJson className="h-3 w-3" />
            导入世界书
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (!f) return
              setMsg(await p.importWorldBookFile(f))
              setExpandedId(null)
            }}
          />
        </span>
      </div>

      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        世界书 = 按触发词注入的背景设定库（兼容酒馆规则）：聊天里出现触发词，对应条目才进她的提示词；「常驻」条目每轮都带。整卡导入含
        character_book 的酒馆角色卡时会自动一起带进来。
      </p>

      {msg?.error ? (
        <p className="mt-1.5 text-xs text-destructive">{msg.error}</p>
      ) : null}
      {msg?.ok ? (
        <p className="mt-1.5 text-xs text-primary">{msg.ok}</p>
      ) : null}

      {book ? (
        <div className="mt-2 flex flex-wrap items-end gap-2 rounded-2xl border border-border/60 bg-background/50 px-2.5 py-2 text-xs text-muted-foreground">
          <label>
            书名
            <input
              value={book.name ?? ""}
              maxLength={100}
              onChange={(e) =>
                p.setDraftWorldBookMeta({ name: e.target.value })
              }
              placeholder="选填"
              className="mt-0.5 block w-28 rounded-lg border border-border bg-background/80 px-1.5 py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
            />
          </label>
          <label>
            扫描深度（最近 N 条消息）
            <input
              type="number"
              value={book.scanDepth}
              min={1}
              max={50}
              onChange={(e) =>
                p.setDraftWorldBookMeta({
                  scanDepth: Math.max(
                    1,
                    Math.min(50, Number(e.target.value) || 2),
                  ),
                })
              }
              className="mt-0.5 block w-16 rounded-lg border border-border bg-background/80 px-1.5 py-1 text-xs text-foreground outline-none focus:border-primary/50"
            />
          </label>
          <button
            type="button"
            title="开启后：已激活条目的正文也会继续触发别的条目（链式激活）"
            onClick={() =>
              p.setDraftWorldBookMeta({
                recursiveScanning: !book.recursiveScanning,
              })
            }
            className={cn(
              "rounded-full border px-2 py-1 transition focus-visible:shadow-[var(--focus-ring)]",
              book.recursiveScanning
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
            )}
          >
            递归扫描
          </button>
          <button
            type="button"
            onClick={() => {
              p.clearDraftWorldBook()
              setExpandedId(null)
              setMsg(null)
            }}
            className="ml-auto rounded-full border border-border px-2 py-1 text-xs text-muted-foreground transition hover:border-destructive/50 hover:text-destructive focus-visible:shadow-[var(--focus-ring)]"
          >
            清空整本
          </button>
        </div>
      ) : null}

      <div className="mt-2 flex flex-col gap-1.5">
        {entries.map((entry) => (
          <WorldBookEntryRow
            key={entry.id}
            entry={entry}
            expanded={expandedId === entry.id}
            onToggleExpand={() =>
              setExpandedId(expandedId === entry.id ? null : entry.id)
            }
            onUpdate={(patch) => p.updateDraftWorldEntry(entry.id, patch)}
            onDelete={() => {
              p.deleteDraftWorldEntry(entry.id)
              if (expandedId === entry.id) setExpandedId(null)
            }}
          />
        ))}
        <button
          type="button"
          onClick={() => {
            const nextId = entries.length
              ? Math.max(...entries.map((e) => e.id)) + 1
              : 0
            p.addDraftWorldEntry()
            setExpandedId(nextId)
            setMsg(null)
          }}
          className="inline-flex items-center justify-center gap-1 rounded-full border border-dashed border-border bg-secondary/40 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
        >
          <Plus className="h-3 w-3" />
          新建条目
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        世界书随角色保存并进角色库；导出的角色 JSON 会带标准 character_book
        字段，拿回酒馆也能直接用。
      </p>
    </section>
  )
}
