import { useEffect, useRef, useState } from "react"
import { Loader2, UserRoundPen, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { fileToPersistentAvatarDataUrl, type UserIdentity } from "@/lib/personas"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 当前对话自己的身份（严格会话级：没设过就是空，不回落任何全局默认） */
  identity?: UserIdentity | null
  /** 保存（称呼/头像/自述）：只写进当前对话，随会话云同步，不影响其他对话 */
  onSave: (next: UserIdentity) => void
  /** 清除当前对话的身份 */
  onClear: () => void
  /** 开场前必填称呼：不设名字不能关闭弹窗 */
  requireName?: boolean
}

/** 我的身份：昵称 / 头像 / 怎么向「她」描述自己，按对话独立设置，聊天时她会参考 */
export function UserIdentityDialog({
  open,
  onOpenChange,
  identity,
  onSave,
  onClear,
  requireName = false,
}: Props) {
  const [name, setName] = useState("")
  const [note, setNote] = useState("")
  const [avatarUrl, setAvatarUrl] = useState("")
  const [avatarBusy, setAvatarBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  // 每次打开都从当前对话自己的身份回填
  useEffect(() => {
    if (!open) return
    setName(identity?.name ?? "")
    setNote(identity?.note ?? "")
    setAvatarUrl(identity?.avatarUrl ?? "")
  }, [open, identity])

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith("image/")) return
    setAvatarBusy(true)
    try {
      setAvatarUrl(await fileToPersistentAvatarDataUrl(file))
    } catch {
      /* 压缩失败就保持原头像 */
    } finally {
      setAvatarBusy(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const save = () => {
    if (requireName && !name.trim()) return
    onSave({
      name: name.trim() || undefined,
      avatarUrl: avatarUrl || undefined,
      note: note.trim() || undefined,
    })
    onOpenChange(false)
  }

  const dirty =
    name.trim() !== (identity?.name ?? "") ||
    note.trim() !== (identity?.note ?? "") ||
    avatarUrl !== (identity?.avatarUrl ?? "")

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // 必填称呼时，没设名字不允许关闭
        if (requireName && !next) return
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2 title-ink-solid">
            <UserRoundPen className="h-4 w-4 text-primary" />
            我的身份
          </DialogTitle>
          <DialogDescription>
            设定你在这段对话里的称呼和头像——她回话时会按这个身份跟你相处。每段对话的身份各自独立：这里设置或清除都只影响当前对话，新开的对话从空白开始，不沿用其他对话的头像和简介。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-primary/25 bg-primary/10"
              title="换一张头像"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="我的头像"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-primary">
                  {(name.trim() || "你").slice(0, 1)}
                </span>
              )}
              {avatarBusy ? (
                <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </span>
              ) : null}
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">头像</div>
              <div className="text-xs text-muted-foreground">
                点左侧方块选图；只显示在你自己的气泡旁边
              </div>
              {avatarUrl ? (
                <button
                  type="button"
                  onClick={() => setAvatarUrl("")}
                  className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground underline decoration-dashed underline-offset-2 hover:text-foreground"
                >
                  <X className="h-3 w-3" /> 移除头像
                </button>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void pickAvatar(e.target.files?.[0])}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="identity-name">
              怎么称呼你{requireName ? <span className="text-primary"> *</span> : ""}
            </label>
            <Input
              id="identity-name"
              maxLength={20}
              autoFocus={requireName}
              placeholder={
                requireName
                  ? "先告诉她该怎么叫你，比如：阿哲 / 老公 / 老板"
                  : "比如：阿哲 / 老公 / 老板（留空就叫「你」）"
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {requireName ? (
              <p className="text-xs text-primary">
                设好称呼她才好开口打招呼，这一步先告诉她你是谁
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="identity-note">
              你怎么介绍自己
            </label>
            <Textarea
              id="identity-note"
              maxLength={500}
              rows={4}
              placeholder="你的职业、和她的关系、希望被怎么对待……想到什么写什么，她都会记着。比如：「我是做设计的，经常加班，她平时要多体谅我一点、主动撒娇哄我」"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="text-right text-xs text-muted-foreground">
              {note.length} / 500
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          {!requireName &&
          (identity?.name || identity?.note || identity?.avatarUrl) ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                onClear()
                onOpenChange(false)
              }}
            >
              清除身份
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {!requireName ? (
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                取消
              </Button>
            ) : null}
            <Button size="sm" onClick={save} disabled={!dirty}>
              {requireName ? "告诉她" : "保存身份"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
