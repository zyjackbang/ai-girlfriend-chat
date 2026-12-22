import { useEffect, useRef, useState } from "react"
import {
  Camera,
  ImageOff,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
  Upload,
  UserRoundPlus,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { uploadAigcMedia } from "@/lib/aigc"
import { toPermanentRhUrl } from "@/lib/photoPersist"
import { useAdminMode } from "@/lib/adminMode"
import type { GirlfriendPersona } from "@/lib/personas"
import { cn, thumbUrl } from "@/lib/utils"

type AdminPanelDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 角色库列表（给「角色参考图」功能选角色用） */
  personas: GirlfriendPersona[]
  /** 给某个角色设置/移除返图参考图（按角色名匹配） */
  onSetPersonaRefImage: (name: string, url: string | null) => void
  /** 去新建角色卡（角色管理页） */
  onCreatePersona: () => void
  /** 解锁状态变化时持久化到账号（跟随账号解锁） */
  onAdminUnlocked: (unlocked: boolean) => void
}

/**
 * 管理员面板：聊天页顶部「管理员」入口打开。
 * 未解锁 = 输唯一管理员密码；解锁后开放管理员功能——
 * 数值保护解锁（她的状态数值可自由调整）、新建角色卡、给角色上传参考图。
 * 解锁状态跟随账号：登录的账号解锁过，换设备/刷新也保持解锁。
 */
export function AdminPanelDialog({
  open,
  onOpenChange,
  personas,
  onSetPersonaRefImage,
  onCreatePersona,
  onAdminUnlocked,
}: AdminPanelDialogProps) {
  const { unlocked, unlock, lock } = useAdminMode()
  const [pwdInput, setPwdInput] = useState("")
  const [pwdError, setPwdError] = useState("")
  // 角色参考图：当前选中的角色名 + 上传状态
  const [refPersonaName, setRefPersonaName] = useState("")
  const [refBusy, setRefBusy] = useState(false)
  const [refMessage, setRefMessage] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  // 每次打开复位输入区（解锁状态本身不复位：跟随账号全局共享）
  useEffect(() => {
    if (open) {
      setPwdInput("")
      setPwdError("")
      setRefMessage("")
      setRefPersonaName((prev) => {
        if (prev && personas.some((p) => p.name === prev)) return prev
        return personas[0]?.name ?? ""
      })
    }
  }, [open, personas])

  const submitPwd = () => {
    const pwd = pwdInput.trim()
    if (!pwd) {
      setPwdError("请输入管理员密码")
      return
    }
    if (!unlock(pwd)) {
      setPwdError("密码不对")
      return
    }
    setPwdInput("")
    setPwdError("")
    onAdminUnlocked(true)
  }

  const refPersona = personas.find((p) => p.name === refPersonaName)

  const pickRefFile = async (file: File | undefined) => {
    if (!file || refBusy || !refPersona) return
    if (!/^image\//.test(file.type)) {
      setRefMessage("只能选图片文件哦")
      return
    }
    setRefBusy(true)
    setRefMessage("")
    try {
      const res = await uploadAigcMedia(file, "image")
      const url = toPermanentRhUrl(
        (res.ok ? res.downloadUrl || res.download_url : "") || "",
      )
      if (!url) {
        setRefMessage("照片没传上去，换个文件再试试")
        return
      }
      onSetPersonaRefImage(refPersona.name, url)
      setRefMessage(`「${refPersona.name}」的参考图设好了，用她开聊后发 /image 生效`)
    } catch {
      setRefMessage("上传失败了，稍后再试一次")
    } finally {
      setRefBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {unlocked ? (
              <ShieldCheck className="h-4 w-4 text-primary" />
            ) : (
              <Lock className="h-4 w-4 text-muted-foreground" />
            )}
            管理员模式
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {unlocked
              ? "管理员功能已解锁，本账号内持续有效，直到你手动退出。"
              : "输入管理员密码解锁管理员功能。解锁跟随账号：这个账号解锁过，换设备登录也保持解锁。"}
          </DialogDescription>
        </DialogHeader>

        {!unlocked ? (
          <div className="space-y-2">
            <input
              type="password"
              value={pwdInput}
              onChange={(e) => setPwdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitPwd()
              }}
              placeholder="输入管理员密码"
              className="h-10 w-full rounded-xl border border-border/70 bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            />
            {pwdError ? (
              <p className="text-xs text-destructive">{pwdError}</p>
            ) : null}
            <button
              type="button"
              onClick={submitPwd}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              <Unlock className="h-4 w-4" />
              解锁管理员模式
            </button>
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {/* 功能 1：数值保护解锁 */}
            <div className="rounded-2xl border border-border/70 bg-card/60 p-3 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-card-foreground">
                    数值保护已解锁
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    聊天里点开她的头像 →「对你的状态」，好感 / 依赖 / 堕落 /
                    敏感点数值和重置按钮都可以自由调整了。
                  </p>
                </div>
              </div>
            </div>

            {/* 功能 2：新建角色卡 */}
            <div className="rounded-2xl border border-border/70 bg-card/60 p-3 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <UserRoundPlus className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-card-foreground">
                    新建角色卡
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    去角色管理页定义一个新角色：名字、头像、人设、语音气质。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCreatePersona}
                  className="shrink-0 rounded-xl border border-primary bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
                >
                  去新建
                </button>
              </div>
            </div>

            {/* 功能 3：角色参考图 */}
            <div className="rounded-2xl border border-border/70 bg-card/60 p-3 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Camera className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-card-foreground">
                    角色参考图
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    给角色传一张形象参考图，用她开聊天时自动成为返图底图（聊天里发{" "}
                    <code className="rounded bg-secondary px-1 py-0.5 text-[11px] text-foreground">
                      /image
                    </code>{" "}
                    她拍给你）。
                  </p>
                </div>
              </div>
              {personas.length === 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  角色库还是空的，先去「新建角色卡」创建一个角色吧。
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  <select
                    value={refPersonaName}
                    onChange={(e) => {
                      setRefPersonaName(e.target.value)
                      setRefMessage("")
                    }}
                    className="h-9 w-full rounded-xl border border-border/70 bg-background px-2 text-xs text-foreground outline-none focus:border-primary"
                  >
                    {personas.map((p) => (
                      <option key={p.savedAt ?? p.name} value={p.name}>
                        {p.name || "未命名角色"}
                      </option>
                    ))}
                  </select>
                  <div className="relative overflow-hidden rounded-xl border border-dashed border-border bg-secondary/30">
                    {refPersona?.refImageUrl ? (
                      <img
                        src={thumbUrl(refPersona.refImageUrl, 600)}
                        alt={`${refPersona.name}的参考图`}
                        loading="lazy"
                        decoding="async"
                        className="max-h-44 w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-24 flex-col items-center justify-center gap-1.5 text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                        <span className="text-xs">
                          {refPersona ? "还没设置参考图" : "先选一个角色"}
                        </span>
                      </div>
                    )}
                  </div>
                  {refMessage ? (
                    <p className="text-xs text-primary">{refMessage}</p>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={refBusy || !refPersona}
                      onClick={() => fileRef.current?.click()}
                      className={cn(
                        "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60",
                      )}
                    >
                      {refBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {refBusy
                        ? "上传中…"
                        : refPersona?.refImageUrl
                          ? "换一张"
                          : "上传参考图"}
                    </button>
                    {refPersona?.refImageUrl ? (
                      <button
                        type="button"
                        disabled={refBusy}
                        onClick={() => {
                          onSetPersonaRefImage(refPersona.name, null)
                          setRefMessage(`已移除「${refPersona.name}」的参考图`)
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-foreground disabled:opacity-60"
                      >
                        <ImageOff className="h-3.5 w-3.5" />
                        移除
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                lock()
                onAdminUnlocked(false)
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border/70 px-3 py-2 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <Lock className="h-3.5 w-3.5" />
              退出管理员模式（重新上锁）
            </button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            void pickRefFile(e.target.files?.[0])
            e.target.value = ""
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
