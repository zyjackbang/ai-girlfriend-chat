import { BODY_PART_META } from "@/pages/Home/useHome"
import type { GirlStatusReport } from "@/pages/Home/useHome"

const AXIS_META = [
  { key: "affection", label: "好感" },
  { key: "dependence", label: "依赖" },
  { key: "corruption", label: "堕落" },
] as const

/**
 * 状态数值变动即时提示：每轮聊完有实际增减时，在消息列表顶部
 * 浮出小胶囊（原因标签 + 三轴增减 + 档位变化），数秒后自动消失。
 * 只读展示，不挡操作（pointer-events-none）。
 */
export function StatusDeltaHint({
  hint,
}: {
  hint: (GirlStatusReport & { id: number }) | null
}) {
  if (!hint) return null
  const moved = AXIS_META.filter((a) => hint.deltas[a.key] !== 0)
  const bodyMoved = hint.bodyDeltas ?? []
  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex justify-center px-3">
      <div
        key={hint.id}
        className="status-hint max-w-full rounded-2xl border border-border/70 bg-card/95 px-3 py-1.5 shadow-lg backdrop-blur-sm"
      >
        {hint.tags.length ? (
          <p className="text-center text-[11px] font-medium leading-4 text-foreground">
            {hint.tags.join(" · ")}
          </p>
        ) : null}
        <p className="flex flex-wrap items-center justify-center gap-x-2 pt-0.5 text-[11px] leading-4">
          {moved.map((a) => {
            const d = hint.deltas[a.key]
            return (
              <span
                key={a.key}
                className={
                  d > 0
                    ? "font-semibold text-primary"
                    : "font-medium text-muted-foreground"
                }
              >
                {a.label}
                {d > 0 ? ` +${d}` : ` ${d}`}
              </span>
            )
          })}
          {hint.levelChanges.map((t) => (
            <span key={t} className="font-semibold text-primary">
              {t}
            </span>
          ))}
        </p>
        {bodyMoved.length ? (
          <p className="flex flex-wrap items-center justify-center gap-x-2 pt-0.5 text-[11px] leading-4">
            {bodyMoved.map((b) => {
              const meta = BODY_PART_META.find((m) => m.key === b.key)
              // 主体显示当下状态起伏；敏感系数这轮有开发时附在括号里
              const main = b.arousalDelta
              const up = main > 0 || (main === 0 && b.sensDelta > 0)
              const signed = (n: number) => (n > 0 ? ` +${n}` : ` ${n}`)
              return (
                <span
                  key={b.key}
                  className={
                    up ? "font-medium text-primary" : "text-muted-foreground"
                  }
                >
                  {meta?.label}
                  {main !== 0 ? signed(main) : ""}
                  {b.sensDelta !== 0
                    ? `（敏${b.sensDelta > 0 ? "+" : ""}${b.sensDelta}）`
                    : ""}
                </span>
              )
            })}
          </p>
        ) : null}
      </div>
    </div>
  )
}
