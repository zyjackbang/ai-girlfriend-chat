import { useRef } from "react"
import {
  AudioLines,
  Check,
  Loader2,
  Upload,
  Volume2,
} from "lucide-react"
import type { PersonasLogic } from "@/pages/Personas/usePersonas"
import { TONE_NOTE_PRESETS } from "@/lib/personas"
import { cn } from "@/lib/utils"

/** 语音身份区：选音色（内置 / 已克隆 / 跟随全局）+ 上传样本克隆 + 试听 + 气质描述 */
export function VoiceIdentitySection({ p }: { p: PersonasLogic }) {
  const sampleRef = useRef<HTMLInputElement | null>(null)
  const selectedId = p.draft.voiceId

  return (
    <section
      aria-label="语音身份"
      className="rounded-2xl border border-border/70 bg-secondary/30 p-3 shadow-sm"
    >
      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <AudioLines className="h-4 w-4 text-primary" />
        语音身份
        <span className="text-xs font-normal text-muted-foreground">
          聊天时她用这个声音说话
        </span>
      </h4>

      <div className="mt-2 flex flex-col gap-1.5">
        {p.voiceOptions.map((opt) => {
          const active = selectedId === opt.id
          return (
            <button
              key={opt.id || "follow-global"}
              type="button"
              onClick={() => p.setDraftField("voiceId", opt.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs shadow-sm transition focus-visible:shadow-[var(--focus-ring)]",
                active
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border",
                )}
              >
                {active ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{opt.label}</span>
                <span className="block truncate text-muted-foreground">
                  {opt.hint}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => p.setDraftField("voiceHd", !p.draft.voiceHd)}
        className="mt-2 flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-background/60 px-2.5 py-2 text-left shadow-sm transition hover:border-primary/35 focus-visible:shadow-[var(--focus-ring)]"
      >
        <span className="min-w-0">
          <span className="block text-xs font-medium text-foreground">
            HD 自然音质（speech-2.8-hd）
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            旧内置元气女声朗读走旗舰引擎，语气最像真人（约 ¥0.62/次）；关闭走标准引擎
            speech-2.8-turbo（约 ¥0.37/次）。内置小柔音色与克隆音色按绑定引擎，不受此开关影响
          </span>
        </span>
        <span
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition",
            p.draft.voiceHd ? "bg-primary" : "bg-muted",
          )}
        >
          <span
            className={cn(
              "inline-block transform rounded-full bg-background shadow transition",
              p.draft.voiceHd ? "translate-x-[1.375rem]" : "translate-x-1",
            )}
            style={{ height: "1.125rem", width: "1.125rem" }}
          />
        </span>
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => sampleRef.current?.click()}
          disabled={p.cloneBusy}
          title="上传 10 秒以上连续说话的 mp3/wav 样本，克隆成她的专属音色"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-background/70 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary disabled:opacity-50 focus-visible:shadow-[var(--focus-ring)]"
        >
          {p.cloneBusy ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Upload className="h-3 w-3" />
          )}
          {p.cloneBusy ? "克隆中…" : "上传样本克隆音色"}
        </button>
        <button
          type="button"
          onClick={p.previewVoice}
          disabled={p.previewBusy}
          title="用当前选中的音色读一句话试听"
          className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs text-primary shadow-sm transition hover:bg-primary/15 disabled:opacity-50 focus-visible:shadow-[var(--focus-ring)]"
        >
          {p.previewBusy ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Volume2 className="h-3 w-3" />
          )}
          {p.previewBusy ? "准备中…" : "试听这个音色"}
        </button>
        <input
          ref={sampleRef}
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (f) p.cloneVoiceFromFile(f)
          }}
        />
      </div>
      {p.voiceMessage ? (
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {p.voiceMessage}
        </p>
      ) : null}

      <label className="mt-2.5 block text-xs font-medium text-foreground">
        气质描述（影响她的语气措辞）
        <textarea
          value={p.draft.toneNote}
          maxLength={100}
          rows={2}
          onChange={(e) => p.setDraftField("toneNote", e.target.value)}
          placeholder="例如：软糯黏人，句尾爱带语气词，撒娇时会拖长音"
          className="mt-1 w-full resize-none rounded-xl border border-border bg-background/80 px-2.5 py-2 text-xs leading-relaxed text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
        />
        <span className="mt-0.5 block text-right text-xs text-muted-foreground">
          {p.draft.toneNote.length}/100
        </span>
      </label>

      <div className="mt-2">
        <p className="text-xs font-medium text-foreground">
          气质预设
          <span className="ml-1 font-normal text-muted-foreground">
            点一下填入，还能接着改；再点一下取消
          </span>
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {TONE_NOTE_PRESETS.map((t) => {
            const active = p.draft.toneNote === t.note
            return (
              <button
                key={t.label}
                type="button"
                title={t.note}
                onClick={() =>
                  p.setDraftField("toneNote", active ? "" : t.note)
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs shadow-sm transition focus-visible:shadow-[var(--focus-ring)]",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
