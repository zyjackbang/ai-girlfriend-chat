import type { EXAMPLE_PROMPTS, H3Mode } from "@/pages/Home/useHome"
import { cn } from "@/lib/utils"

type ChatEmptyStateProps = {
  examples: typeof EXAMPLE_PROMPTS
  onPick: (text: string, mode: H3Mode) => void
  modeHint: string
  title?: string
  body?: string
}

export function ChatEmptyState({
  examples,
  onPick,
  modeHint,
}: ChatEmptyStateProps) {
  const showExamples = examples.length > 0
  return (
    <div className="flex min-h-0 flex-1 flex-col px-1 pt-[18%] sm:pt-[20%]">
      <div className="mx-auto w-full max-w-sm space-y-2 opacity-50">
        {modeHint ? (
          <p className="line-clamp-2 px-1 text-center text-xs leading-relaxed text-muted-foreground/40">
            {modeHint}
          </p>
        ) : null}

        {showExamples ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs tracking-wide text-muted-foreground/35">
                示例
              </p>
              <span className="text-xs text-muted-foreground/30">点选</span>
            </div>
            <div className="grid gap-1">
              {examples.map((ex) => (
                <button
                  key={ex.title}
                  type="button"
                  onClick={() => onPick(ex.text, ex.mode)}
                  className={cn(
                    "group w-full rounded-lg border border-border/35 bg-transparent px-2.5 py-1.5 text-left transition hover:border-border/55 hover:bg-secondary/20 focus-visible:shadow-[var(--focus-ring)]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-muted-foreground/50 group-hover:text-muted-foreground/70">
                      {ex.title}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground/30">
                      {ex.mode}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs leading-relaxed text-muted-foreground/30">
                    {ex.text}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="px-1 text-center text-xs text-muted-foreground/35">
            在下方输入开始
          </p>
        )}
      </div>
    </div>
  )
}
