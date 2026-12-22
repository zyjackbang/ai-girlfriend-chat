import { useRef, useState } from "react"
import {
  AudioLines,
  Check,
  Info,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { BUILTIN_TTS_VOICE_LABEL, CLONE_VOICE_ID } from "@/lib/personas"
import { type ClonedVoice } from "@/lib/userSettings"

type VoiceLabDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  ttsOn: boolean
  setTtsOn: (v: boolean) => void
  ttsAuto: boolean
  setTtsAuto: (v: boolean) => void
  ttsBrowserVoice: boolean
  setTtsBrowserVoice: (v: boolean) => void
  ttsEnNormalize: boolean
  setTtsEnNormalize: (v: boolean) => void
  ttsSpeed: number
  setTtsSpeed: (v: number) => void
  /** HD 自然音质（内置音色专用）：走旗舰引擎，语气最像真人，费用更高 */
  ttsHd: boolean
  setTtsHd: (v: boolean) => void
  /** 朗读引擎供应方：minimax=小柔/克隆体系，doubao=豆包 3.0 固定女声 */
  ttsProvider: "minimax" | "doubao"
  setTtsProvider: (v: "minimax" | "doubao") => void
  customVoiceId: string
  customVoiceName: string
  cloneBusy: boolean
  voiceMessage: string
  /** 音色库：所有上传克隆过的音色（命名 / 切换 / 删除） */
  clonedVoices?: ClonedVoice[]
  onUseVoice?: (voiceId: string) => void
  onRenameVoice?: (voiceId: string, name: string) => void
  onDeleteVoice?: (voiceId: string) => void
  /** 用当前设置试听一句示例语音 */
  onPreview: () => void
  /** 试听语音生成中 */
  previewBusy?: boolean
  onClone: (file: File) => void
  onUseBuiltin: () => void
}

function ToggleRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string
  desc: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 px-3 py-2.5 text-left transition hover:border-primary/35"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {desc}
        </span>
      </span>
      <span
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition",
          checked ? "bg-primary" : "bg-muted",
        )}
      >
        <span
          className={cn(
            "inline-block h-4.5 w-4.5 transform rounded-full bg-background shadow transition",
            checked ? "translate-x-[1.375rem]" : "translate-x-1",
          )}
          style={{ height: "1.125rem", width: "1.125rem" }}
        />
      </span>
    </button>
  )
}

export function VoiceLabDialog({
  open,
  onOpenChange,
  ttsOn,
  setTtsOn,
  ttsAuto,
  setTtsAuto,
  ttsBrowserVoice,
  setTtsBrowserVoice,
  ttsEnNormalize,
  setTtsEnNormalize,
  ttsSpeed,
  setTtsSpeed,
  ttsHd,
  setTtsHd,
  ttsProvider,
  setTtsProvider,
  customVoiceId,
  customVoiceName,
  cloneBusy,
  voiceMessage,
  clonedVoices,
  onUseVoice,
  onRenameVoice,
  onDeleteVoice,
  onPreview,
  previewBusy,
  onClone,
  onUseBuiltin,
}: VoiceLabDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  // 音色库行内改名 / 删除两步确认
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameText, setRenameText] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const voices = clonedVoices ?? []
  const isDoubao = ttsProvider === "doubao"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AudioLines className="h-4 w-4 text-primary" />
            语音朗读
          </DialogTitle>
          <DialogDescription>
            让她用有情绪的声音回话，还能上传音频定制她的声线。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2.5">
          <ToggleRow
            title="语音朗读"
            desc="助手气泡上出现「听她读」按钮"
            checked={ttsOn}
            onChange={setTtsOn}
          />
          <ToggleRow
            title="自动朗读"
            desc="她回完话就自动读出来（打字时不打断）"
            checked={ttsOn && ttsAuto}
            onChange={(v) => {
              setTtsAuto(v)
              if (v) setTtsOn(true)
            }}
          />
          <ToggleRow
            title="免费浏览器声音"
            desc="不花积分，但没有情绪、声音较机械；关掉则用 AI 音色（按字数少量计费）"
            checked={ttsBrowserVoice}
            onChange={setTtsBrowserVoice}
          />
          {!ttsBrowserVoice ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <p className="text-sm font-medium text-foreground">朗读引擎</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                两套引擎随时切换，只影响 AI 音色，不影响对话内容
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTtsProvider("minimax")}
                  className={cn(
                    "rounded-xl border px-2.5 py-2 text-left transition",
                    !isDoubao
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background/60 hover:border-primary/40",
                  )}
                >
                  <span className="block text-xs font-medium text-foreground">
                    情绪引擎
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                    支持七档情绪与声音克隆，可用小柔或你定制的声线
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTtsProvider("doubao")}
                  className={cn(
                    "rounded-xl border px-2.5 py-2 text-left transition",
                    isDoubao
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background/60 hover:border-primary/40",
                  )}
                >
                  <span className="block text-xs font-medium text-foreground">
                    豆包引擎
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                    固定女声「团子」，咬字清亮；情绪靠语速音调表达，不支持克隆
                  </span>
                </button>
              </div>
              {isDoubao ? (
                <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
                  <Info className="mt-0.5 h-3 w-3 shrink-0" />
                  豆包引擎使用固定女声，下方的声音克隆与 HD 音质暂不可用；想用自己定制的声线切回情绪引擎即可。
                </p>
              ) : null}
            </div>
          ) : null}
          {!ttsBrowserVoice && !isDoubao ? (
            <ToggleRow
              title="HD 自然音质"
              desc="用旗舰语音引擎朗读，语气起伏最像真人（约 ¥0.62/次；关掉为标准引擎约 ¥0.37/次）。内置小柔音色与自定义克隆音色按绑定引擎走，不受此开关影响"
              checked={ttsHd}
              onChange={setTtsHd}
            />
          ) : null}
          {!ttsBrowserVoice ? (
            <ToggleRow
              title="英文发音更地道"
              desc="句子里夹英文时，用更自然的英文读法（中英混排场景推荐打开）"
              checked={ttsEnNormalize}
              onChange={setTtsEnNormalize}
            />
          ) : null}

          <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">
                语速
              </span>
              <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <input
                  type="number"
                  aria-label="语速数值"
                  min={0.5}
                  max={2}
                  step={0.01}
                  value={String(ttsSpeed)}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (!Number.isFinite(v)) return
                    setTtsSpeed(
                      Math.min(2, Math.max(0.5, Math.round(v * 100) / 100)),
                    )
                  }}
                  className="w-14 rounded-md border border-border bg-background px-1.5 py-0.5 text-right text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                />
                x
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                aria-label="语速减0.01"
                title="慢一点（−0.01）"
                disabled={ttsSpeed <= 0.5}
                onClick={() =>
                  setTtsSpeed(Math.max(0.5, Math.round((ttsSpeed - 0.01) * 100) / 100))
                }
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background text-sm font-semibold text-foreground transition hover:border-primary/50 hover:text-primary disabled:opacity-40"
              >
                −
              </button>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.01}
                value={ttsSpeed}
                onChange={(e) => setTtsSpeed(Number(e.target.value))}
                className="w-full accent-primary"
              />
              <button
                type="button"
                aria-label="语速加0.01"
                title="快一点（+0.01）"
                disabled={ttsSpeed >= 2}
                onClick={() =>
                  setTtsSpeed(Math.min(2, Math.round((ttsSpeed + 0.01) * 100) / 100))
                }
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background text-sm font-semibold text-foreground transition hover:border-primary/50 hover:text-primary disabled:opacity-40"
              >
                ＋
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[0.8, 1, 1.2, 1.5].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTtsSpeed(v)}
                  className={
                    Math.abs(ttsSpeed - v) < 0.005
                      ? "rounded-full border border-primary bg-primary/15 px-2.5 py-1 text-xs font-medium text-primary transition"
                      : "rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-primary"
                  }
                >
                  {v.toFixed(1)}x
                </button>
              ))}
            </div>
          </div>

          {!isDoubao ? (
          <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
            <p className="text-sm font-medium text-foreground">她的声线</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {customVoiceId && customVoiceId !== CLONE_VOICE_ID
                ? `当前：${customVoiceName || "我的音色"}（跟着账号走，换设备登录自动带出）`
                : `当前：${BUILTIN_TTS_VOICE_LABEL}（所有人开箱可用，无需克隆）`}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={cloneBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary shadow-sm transition hover:bg-primary/15 disabled:opacity-50"
              >
                {cloneBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {cloneBusy ? "克隆中…" : "上传音频定制音色"}
              </button>
              <button
                type="button"
                disabled={previewBusy}
                onClick={onPreview}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs text-foreground shadow-sm transition hover:border-primary/35 hover:text-primary disabled:opacity-50"
              >
                {previewBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <AudioLines className="h-3.5 w-3.5" />
                )}
                {previewBusy ? "准备中…" : "试听当前设置"}
              </button>
              {customVoiceId ? (
                <button
                  type="button"
                  disabled={cloneBusy}
                  onClick={() => onUseBuiltin()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/35 hover:text-foreground disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  换回内置音色
                </button>
              ) : null}
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ""
                  if (f) {
                    setPendingFile(f)
                  }
                }}
              />
            </div>
            {pendingFile && !cloneBusy ? (
              <div className="mt-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2">
                <p className="text-xs text-foreground">
                  已选择「{pendingFile.name}」，克隆一次消耗 ¥3.12。
                  建议 10 秒以上清晰人声，太短会失败。确认开始？
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClone(pendingFile)
                      setPendingFile(null)
                    }}
                    className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition hover:opacity-90"
                  >
                    开始克隆
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingFile(null)}
                    className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground"
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : null}
            {voiceMessage ? (
              <p className="mt-2 text-xs text-foreground">{voiceMessage}</p>
            ) : null}
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              录音小技巧：安静环境里连续说 15~30 秒（读一段话就行），mp3 /
              wav 格式，10MB 以内，克隆效果最好。
            </p>
          </div>
          ) : null}

          {/* 音色库：每个上传克隆过的声音一条，可切换 / 改名 / 删除 */}
          {!isDoubao && voices.length > 0 ? (
            <div className="rounded-2xl border border-border bg-secondary/40 px-3 py-2.5">
              <p className="text-sm font-medium text-foreground">我的音色库</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                每个上传克隆的声音都存这里：随时切换、改名或删除，跟着账号走
              </p>
              <ul className="mt-2 space-y-1.5">
                {voices.map((v) => {
                  const active = v.voiceId === customVoiceId
                  const renaming = renamingId === v.voiceId
                  const deleting = deletingId === v.voiceId
                  return (
                    <li
                      key={v.voiceId}
                      className={cn(
                        "rounded-xl border px-2.5 py-2",
                        active
                          ? "border-primary/50 bg-primary/10"
                          : "border-border/70 bg-background/60",
                      )}
                    >
                      {renaming ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={renameText}
                            autoFocus
                            maxLength={24}
                            aria-label="音色名称"
                            onChange={(e) => setRenameText(e.target.value)}
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                !e.nativeEvent.isComposing
                              ) {
                                onRenameVoice?.(v.voiceId, renameText)
                                setRenamingId(null)
                              } else if (e.key === "Escape") {
                                setRenamingId(null)
                              }
                            }}
                            className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus-visible:ring-1 focus-visible:ring-primary"
                          />
                          <button
                            type="button"
                            title="保存名称"
                            aria-label="保存名称"
                            onClick={() => {
                              onRenameVoice?.(v.voiceId, renameText)
                              setRenamingId(null)
                            }}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="取消改名"
                            aria-label="取消改名"
                            onClick={() => setRenamingId(null)}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                            {v.name}
                            {active ? (
                              <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-normal text-primary">
                                使用中
                              </span>
                            ) : null}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground/70">
                            {new Date(v.createdAt).toLocaleDateString("zh-CN")}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {deleting ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteVoice?.(v.voiceId)
                                    setDeletingId(null)
                                  }}
                                  className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-medium text-destructive-foreground transition hover:opacity-90"
                                >
                                  确认删除
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingId(null)}
                                  className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground"
                                >
                                  取消
                                </button>
                              </>
                            ) : (
                              <>
                                {!active ? (
                                  <button
                                    type="button"
                                    disabled={cloneBusy}
                                    onClick={() => onUseVoice?.(v.voiceId)}
                                    className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] text-primary transition hover:bg-primary/15 disabled:opacity-50"
                                  >
                                    使用
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  title="改名"
                                  aria-label={`给「${v.name}」改名`}
                                  onClick={() => {
                                    setRenamingId(v.voiceId)
                                    setRenameText(v.name)
                                  }}
                                  className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-primary"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  title="删除"
                                  aria-label={`删除「${v.name}」`}
                                  onClick={() => setDeletingId(v.voiceId)}
                                  className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
