import { useRef, useState } from "react"
import { Camera, ImageOff, Loader2, Pencil, Save, ShieldCheck, Upload, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { uploadAigcMedia } from "@/lib/aigc"
import { toPermanentRhUrl } from "@/lib/photoPersist"
import { cn, thumbUrl } from "@/lib/utils"
import {
  BODY_AGE_OPTIONS,
  BODY_SHAPE_OPTIONS,
  type BodyAgeOption,
  type BodyShapeOption,
} from "@/lib/bodyType"
import {
  PHOTO_STYLE_OPTIONS,
  type PhotoStyleOption,
} from "@/lib/photoReturnPrompt"
import { type RefSlotView } from "@/pages/Home/useHome"

export type BuiltinRefOption = { url: string; label: string }

/** 风格预设的一句话说明（选中哪个显示哪个） */
const PHOTO_STYLE_HINTS: Record<PhotoStyleOption, string> = {
  写实: "真实生活瞬间的实拍感：电影感氛围、高清摄影质感、自然光线",
  二次元平面: "日式赛璐璐平涂动画风：干净线条与色块、平面着色、动画截图质感",
  二次元半写实: "厚涂插画风（2.5D）：介于动漫与真人之间的精致人物、光影柔和细腻",
}

type RefPhotoDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 4 个参考图栏位（各配一张系统内置默认图，含生效标记） */
  slots: RefSlotView[]
  /** 点栏位图 → 切为生效底图 */
  onSwitchSlot: (index: number) => void
  /** 保存当前选择（写入并等待云端确认） */
  onSaveSelection: () => Promise<boolean>
  /** 栏位改名 */
  onRenameSlot: (index: number, name: string) => void
  /** 栏位换图 / 清空（url=null 恢复该栏位的内置默认图） */
  onSetSlotImage: (index: number, url: string | null, file?: File) => void
  /** 角色自带参考图选项（当前角色设定了返图参考图时出现） */
  builtinRefs: BuiltinRefOption[]
  /** 选角色自带参考图；返回 false = 栏位全被自定义图占满 */
  onPickBuiltin: (url: string) => boolean
  /** 体型设定当前值（写进生图提示词；点已选中的可取消） */
  bodyAge?: BodyAgeOption
  bodyShape?: BodyShapeOption
  onBodyTypeChange?: (age?: BodyAgeOption, shape?: BodyShapeOption) => void
  /** 画面风格预设（写实/二次元平面/二次元半写实；缺省=写实） */
  photoStyle?: PhotoStyleOption
  onPhotoStyleChange?: (style: PhotoStyleOption) => void
  /** 提示词总结模型（与整体模型列表同步；缺省豆包 2.1 Lite） */
  photoPromptModel?: string
  /** 模型分组列表（整体 LLM 列表，作为下拉选项） */
  modelGroups: {
    id: string
    label: string
    hint: string
    options: { id: string; label: string; hint: string }[]
  }[]
  onPhotoPromptModelChange?: (model: string) => void
}

/**
 * 返图参考图管理：4 个栏位各有一张系统内置形象照，所有人随时点图切换
 * 生效底图、改名、上传自己的照片覆盖；清空栏位会恢复该栏位的内置图。
 */
export function RefPhotoDialog({
  open,
  onOpenChange,
  slots,
  onSwitchSlot,
  onSaveSelection,
  onRenameSlot,
  onSetSlotImage,
  builtinRefs,
  onPickBuiltin,
  bodyAge,
  bodyShape,
  onBodyTypeChange,
  photoStyle,
  onPhotoStyleChange,
  photoPromptModel,
  modelGroups,
  onPhotoPromptModelChange,
}: RefPhotoDialogProps) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [pickIndex, setPickIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [renamingIndex, setRenamingIndex] = useState<number | null>(null)
  const [renameText, setRenameText] = useState("")
  const [saving, setSaving] = useState(false)

  const pickFile = async (file: File | undefined, index: number) => {
    if (!file || busy) return
    if (!/^image\//.test(file.type)) {
      setMessage("只能选图片文件哦")
      return
    }
    setBusy(true)
    setMessage("")
    try {
      const res = await uploadAigcMedia(file, "image")
      const url = toPermanentRhUrl(
        (res.ok ? res.downloadUrl || res.download_url : "") || "",
      )
      if (!url) {
        setMessage("照片没传上去，换个文件再试试")
        return
      }
      onSetSlotImage(index, url, file)
      setMessage(`已存进 ${index + 1} 号栏位（生效栏位不变）`)
    } catch {
      setMessage("上传失败了，稍后再试一次")
    } finally {
      setBusy(false)
    }
  }

  const commitRename = () => {
    if (renamingIndex != null) onRenameSlot(renamingIndex, renameText)
    setRenamingIndex(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Camera className="h-4 w-4 text-primary" />
            返图参考图
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            参考图全部聊天通用（不用再给每个聊天单独设置）。4
            个栏位各有一张系统内置形象照，点栏位里的图即可切换生效底图（/image
            返图用它），点名字改名。上传自己的照片会覆盖该栏位；清空栏位会恢复这张内置图。
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          {slots.map((slot) => {
            const renaming = renamingIndex === slot.index
            return (
              <div
                key={slot.index}
                className={cn(
                  "relative flex flex-col overflow-hidden rounded-xl border bg-secondary/30",
                  slot.active
                    ? "border-primary ring-2 ring-primary/40"
                    : "border-border/70",
                )}
              >
                {slot.url ? (
                  <button
                    type="button"
                    title="切换为生效参考图"
                    onClick={() => onSwitchSlot(slot.index)}
                    className="relative block aspect-[3/4] w-full overflow-hidden bg-background/20"
                  >
                    <img
                      src={thumbUrl(slot.url, 240)}
                      alt={slot.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    {slot.builtin ? (
                      <span className="absolute left-1 top-1 flex items-center gap-0.5 rounded-full bg-primary/80 px-1.5 py-0.5 text-[9px] font-medium text-primary-foreground">
                        <ShieldCheck className="h-2.5 w-2.5" />
                        内置
                      </span>
                    ) : null}
                  </button>
                ) : (
                  <button
                    type="button"
                    title="上传参考图到这个栏位"
                    disabled={busy}
                    onClick={() => {
                      setPickIndex(slot.index)
                      fileRef.current?.click()
                    }}
                    className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 text-muted-foreground transition hover:text-primary disabled:opacity-50"
                  >
                    {busy && pickIndex === slot.index ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span className="text-[10px]">上传</span>
                  </button>
                )}
                <div className="flex items-center gap-1 px-1.5 pt-1">
                  {renaming ? (
                    <input
                      autoFocus
                      value={renameText}
                      maxLength={12}
                      aria-label="栏位名称"
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing)
                          commitRename()
                        else if (e.key === "Escape") setRenamingIndex(null)
                      }}
                      className="min-w-0 flex-1 rounded border border-border bg-background px-1 py-0.5 text-[10px] text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                    />
                  ) : (
                    <button
                      type="button"
                      title="改名"
                      onClick={() => {
                        setRenamingIndex(slot.index)
                        setRenameText(slot.name)
                      }}
                      className="flex min-w-0 flex-1 items-center gap-0.5 text-left"
                    >
                      <Pencil className="h-2.5 w-2.5 shrink-0 text-muted-foreground/60" />
                      <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-foreground">
                        {slot.name}
                      </span>
                    </button>
                  )}
                  {slot.active ? (
                    <span className="shrink-0 rounded-full bg-primary/15 px-1 py-0.5 text-[9px] font-medium text-primary">
                      生效
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center justify-between px-1.5 py-1">
                  <button
                    type="button"
                    title={slot.url ? "换一张" : "上传"}
                    aria-label={`${slot.name}换图`}
                    disabled={busy}
                    onClick={() => {
                      setPickIndex(slot.index)
                      fileRef.current?.click()
                    }}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                  >
                    <Upload className="h-3 w-3" />
                  </button>
                  {slot.builtin ? (
                    <span className="h-5 w-5" />
                  ) : (
                    <button
                      type="button"
                      title="清空并恢复内置图"
                      aria-label={`${slot.name}恢复内置图`}
                      onClick={() => onSetSlotImage(slot.index, null)}
                      className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
          <div className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border/60 px-1 text-center text-[10px] leading-4 text-muted-foreground/70">
            <ImageOff className="h-3.5 w-3.5" />
            每个栏位都有系统内置形象照；上传自己的照片覆盖该栏位，清空后恢复内置图
          </div>
        </div>

        {/* 保存当前生效栏位：点了立即写入并等待云端确认，刷新后保持 */}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setSaving(true)
              setMessage("正在保存…")
              void onSaveSelection()
                .then((cloud) => {
                  setMessage(
                    cloud
                      ? "参考图选择已保存，刷新后不会丢失"
                      : "已保存在本机（登录后可同步到云端）",
                  )
                })
                .catch(() => setMessage("保存失败了，再点一次试试"))
                .finally(() => setSaving(false))
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-95 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            保存选择
          </button>
        </div>

        {message ? (
          <p className="text-xs text-primary">{message}</p>
        ) : null}

        {/* 角色自带参考图：当前角色设定过返图参考图时出现，所有人可一键取用 */}
        {builtinRefs.length ? (
          <div className="space-y-2 rounded-2xl border border-border/70 bg-secondary/25 p-3">
            <p className="text-xs font-semibold text-card-foreground">
              角色内置参考图
              <span className="ml-1.5 font-normal text-muted-foreground">
                点选存入栏位并设为生效
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {builtinRefs.map((b) => {
                const active = slots.some((s) => s.active && s.url === b.url)
                return (
                  <button
                    key={b.url}
                    type="button"
                    onClick={() => {
                      const ok = onPickBuiltin(b.url)
                      setMessage(
                        ok
                          ? `已切换为「${b.label}」`
                          : "栏位都换成了自定义图，先清空一个栏位恢复内置图再选",
                      )
                    }}
                    className={cn(
                      "flex items-center gap-1.5 rounded-xl border px-2 py-1.5 transition",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/70 bg-background/60 text-foreground hover:border-primary/40",
                    )}
                  >
                    <img
                      src={thumbUrl(b.url, 64)}
                      alt={b.label}
                      loading="lazy"
                      decoding="async"
                      className="h-8 w-8 rounded-lg object-cover"
                    />
                    <span className="text-[11px] font-medium">{b.label}</span>
                    {active ? <ShieldCheck className="h-3.5 w-3.5" /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {/* 画面风格：三档预设基调，写进之后的返图/返视频提示词 */}
        <div className="space-y-2 rounded-2xl border border-border/70 bg-secondary/25 p-3">
          <p className="text-xs font-semibold text-card-foreground">
            画面风格
            <span className="ml-1.5 font-normal text-muted-foreground">
              /image /photo 返图与返视频的画面基调，默认写实
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {PHOTO_STYLE_OPTIONS.map((opt) => {
              const active = (photoStyle ?? "写实") === opt
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onPhotoStyleChange?.(opt)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition",
                    active
                      ? "border-primary bg-primary/15 font-medium text-primary"
                      : "border-border bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  {opt}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground/70">
            {PHOTO_STYLE_HINTS[photoStyle ?? "写实"]}
            ；设定即时保存，跟这个对话走。
          </p>
        </div>

        {/* 提示词总结模型：选谁来把对话整理成画面提示词，选项与整体模型列表同步 */}
        <div className="space-y-2 rounded-2xl border border-border/70 bg-secondary/25 p-3">
          <p className="text-xs font-semibold text-card-foreground">
            提示词总结模型
            <span className="ml-1.5 font-normal text-muted-foreground">
              她返图/返视频前，由这个模型把最近对话整理成画面提示词，默认豆包 2.1 Lite；选了不支持看图的模型会自动改用固定视觉模型，保证都能读懂参考图。她的外貌定妆描述始终由同一个视觉模型反推，不随这里切换，同一状态下外观保持一致
            </span>
          </p>
          <Select
            value={photoPromptModel || "doubao-seed-2.1-lite"}
            onValueChange={(v) => onPhotoPromptModelChange?.(v)}
          >
            <SelectTrigger
              className="w-full"
              aria-label="选择提示词总结模型"
            >
              <SelectValue placeholder="豆包 2.1 Lite" />
            </SelectTrigger>
            <SelectContent>
              {modelGroups.map((group) => (
                <SelectGroup key={group.id}>
                  <SelectLabel>
                    {group.label} · {group.hint}
                  </SelectLabel>
                  {group.options.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.label}
                      <span className="ml-1.5 text-[10px] text-muted-foreground">
                        {opt.hint}
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] leading-relaxed text-muted-foreground/70">
            选项与聊天页顶部的模型列表一致；切换即保存，刷新和换设备都记得。
          </p>
        </div>

        {/* 角色体型设定：写进之后的生图提示词（点选中项可取消） */}
        <div className="space-y-2 rounded-2xl border border-border/70 bg-secondary/25 p-3">
          <p className="text-xs font-semibold text-card-foreground">
            角色体型
            <span className="ml-1.5 font-normal text-muted-foreground">
              会写进生图提示词，点已选中的可取消
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-10 shrink-0 text-[11px] text-muted-foreground">
              年龄段
            </span>
            {BODY_AGE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  onBodyTypeChange?.(
                    bodyAge === opt ? undefined : opt,
                    bodyShape,
                  )
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition",
                  bodyAge === opt
                    ? "border-primary bg-primary/15 font-medium text-primary"
                    : "border-border bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {opt}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-10 shrink-0 text-[11px] text-muted-foreground">
              身材
            </span>
            {BODY_SHAPE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  onBodyTypeChange?.(
                    bodyAge,
                    bodyShape === opt ? undefined : opt,
                  )
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition",
                  bodyShape === opt
                    ? "border-primary bg-primary/15 font-medium text-primary"
                    : "border-border bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {opt}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground/70">
            仅提供成年体型选项；设定即时保存，跟这个对话走，之后每次返图都生效。
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (f) void pickFile(f, pickIndex)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
