import { useState } from "react"
import { Sparkles } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { CHANGELOG, POPUP_MERGED_VERSIONS } from "@/lib/changelog"

type ReleaseNotesDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 打开分步使用教程（与纯文字的版本说明互补） */
  onOpenGuide?: () => void
}

/** 版本说明弹窗：合并展示 POPUP_MERGED_VERSIONS 里的每一版（新在上），
 *  与设置里「更新日志」同一数据源，分「简洁版 / 详细版」两个页签。
 *  首次进入自动弹出一次（由调用方控制），之后随时可在设置 → 更新日志里回看全部版本 */
export function ReleaseNotesDialog({ open, onOpenChange, onOpenGuide }: ReleaseNotesDialogProps) {
  const [tab, setTab] = useState<"brief" | "detail">("brief")
  // 按 POPUP_MERGED_VERSIONS 的顺序（新→旧）取出要合并展示的版本
  const logs = POPUP_MERGED_VERSIONS.map((v) =>
    CHANGELOG.find((l) => l.version === v),
  ).filter((l): l is NonNullable<typeof l> => !!l)
  if (!logs.length) return null
  const titleVersions = logs.map((l) => l.version).join(" + ")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-hidden border-border bg-card text-card-foreground sm:max-w-lg sm:rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display title-ink-solid !inline-flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            版本说明
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {titleVersions} · {logs[0].headline}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-1.5">
          {(
            [
              { id: "brief" as const, label: "简洁版" },
              { id: "detail" as const, label: "详细版" },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
                tab === t.id
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-secondary/60 text-muted-foreground hover:border-primary/40 hover:text-primary",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
          {logs.map((log) => (
            <section
              key={log.version}
              className="rounded-2xl border border-border/70 bg-secondary/30 p-3"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                  {log.version}
                </span>
                <span className="text-xs text-muted-foreground">
                  {log.date} · {log.headline}
                </span>
              </div>

              {tab === "brief" ? (
                <ul className="space-y-1.5 text-sm leading-relaxed text-card-foreground">
                  {log.brief.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="space-y-3 text-sm leading-relaxed">
                  {log.detail.map((sec) => (
                    <div key={sec.group}>
                      <h4 className="mb-1 text-xs font-semibold text-primary">
                        {sec.group}
                      </h4>
                      <ul className="space-y-1">
                        {sec.items.map((item, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 text-muted-foreground"
                          >
                            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
                            <span>{item}</span>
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

        <div className="flex justify-end gap-2">
          {tab === "brief" ? (
            <>
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                知道了
              </Button>
              {onOpenGuide ? (
                <Button variant="outline" size="sm" onClick={onOpenGuide}>
                  分步教程
                </Button>
              ) : null}
              <Button size="sm" onClick={() => setTab("detail")}>
                看详细版
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              {onOpenGuide ? (
                <Button variant="outline" size="sm" onClick={onOpenGuide}>
                  分步教程
                </Button>
              ) : null}
              <Button size="sm" onClick={() => onOpenChange(false)}>
                开始使用
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
