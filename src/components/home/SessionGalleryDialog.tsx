import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowDownWideNarrow,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Heart,
  ImageOff,
  LocateFixed,
  Trash2,
  X,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn, isVideoUrl, thumbUrl } from "@/lib/utils"
import type { GalleryImage } from "@/pages/Home/useHome"

type GalleryFilter = "all" | "generated" | "uploaded" | "favorite"
type GallerySort = "desc" | "asc"

type SessionGalleryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  images: GalleryImage[]
  sessionTitle?: string
  onDelete: (img: GalleryImage) => void
  onToggleFavorite: (img: GalleryImage) => void
  onLocate: (img: GalleryImage) => void
}

const FILTERS: { id: GalleryFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "generated", label: "生成图片" },
  { id: "uploaded", label: "上传图片" },
  { id: "favorite", label: "收藏" },
]

function formatFullTime(ts: number): string {
  if (!ts) return ""
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${p(
    d.getHours(),
  )}:${p(d.getMinutes())}`
}

async function blobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement("canvas")
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext("2d")
  if (!ctx) {
    bitmap.close()
    return blob
  }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b || blob), "image/png"),
  )
}

export function SessionGalleryDialog({
  open,
  onOpenChange,
  images,
  sessionTitle,
  onDelete,
  onToggleFavorite,
  onLocate,
}: SessionGalleryDialogProps) {
  const [filter, setFilter] = useState<GalleryFilter>("all")
  const [sort, setSort] = useState<GallerySort>("desc")
  const [previewIdx, setPreviewIdx] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const list = useMemo(() => {
    const f = images.filter((i) =>
      filter === "all"
        ? true
        : filter === "favorite"
          ? !!i.favorite
          : i.kind === filter,
    )
    return [...f].sort((a, b) =>
      sort === "desc" ? b.createdAt - a.createdAt : a.createdAt - b.createdAt,
    )
  }, [images, filter, sort])

  // 关闭弹窗 / 换筛选时收起大图与删除确认
  useEffect(() => {
    if (!open) {
      setPreviewIdx(null)
      setConfirmDelete(false)
      setCopied(false)
    }
  }, [open])
  useEffect(() => {
    setPreviewIdx(null)
    setConfirmDelete(false)
  }, [filter, sort])
  // 删除后大图索引可能越界：夹回有效范围
  useEffect(() => {
    if (previewIdx != null && previewIdx >= list.length) {
      setPreviewIdx(list.length ? list.length - 1 : null)
      setConfirmDelete(false)
    }
  }, [list.length, previewIdx])

  const current = previewIdx != null ? list[previewIdx] : null

  // 大图键盘翻页：←/→ 切换，Esc 回到网格
  useEffect(() => {
    if (previewIdx == null || !list.length) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight")
        setPreviewIdx((i) => (i == null ? i : (i + 1) % list.length))
      else if (e.key === "ArrowLeft")
        setPreviewIdx((i) => (i == null ? i : (i - 1 + list.length) % list.length))
      else if (e.key === "Escape") setPreviewIdx(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [previewIdx, list.length])

  const downloadImage = useCallback(async (img: GalleryImage) => {
    try {
      const blob = await (await fetch(img.url, { mode: "cors" })).blob()
      const a = document.createElement("a")
      const objectUrl = URL.createObjectURL(blob)
      const stamp = formatFullTime(img.createdAt).replace(/[年月:]/g, "-").replace(/[日\s]/g, "")
      a.href = objectUrl
      a.download = isVideoUrl(img.url) ? `视频-${stamp}.mp4` : `图片-${stamp}.jpg`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000)
    } catch {
      window.open(img.url, "_blank", "noopener")
    }
  }, [])

  const copyImage = useCallback(async (img: GalleryImage) => {
    try {
      const blob = await (await fetch(img.url, { mode: "cors" })).blob()
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": await blobToPng(blob) }),
        ])
      } else {
        await navigator.clipboard.writeText(img.url)
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      try {
        await navigator.clipboard.writeText(img.url)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      } catch {
        /* 剪贴板不可用：静默 */
      }
    }
  }, [])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[92svh] w-[calc(100vw-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:w-auto",
          "max-sm:h-[92svh] max-sm:max-w-none",
        )}
      >
        <DialogHeader className="shrink-0 border-b border-border/60 px-4 py-3 text-left">
          <DialogTitle className="text-base">
            会话图库
            {sessionTitle ? (
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {sessionTitle} · {images.length} 张
              </span>
            ) : null}
          </DialogTitle>
          <DialogDescription className="sr-only">
            当前对话里生成、上传与反推使用过的图片
          </DialogDescription>
        </DialogHeader>

        {/* 工具条：类型筛选 + 时间排序 */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border/60 px-4 py-2.5">
          {FILTERS.map((f) => {
            const count =
              f.id === "all"
                ? images.length
                : f.id === "favorite"
                  ? images.filter((i) => i.favorite).length
                  : images.filter((i) => i.kind === f.id).length
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                  filter === f.id
                    ? "border-primary/45 bg-primary/15 text-primary"
                    : "border-border bg-secondary/60 text-muted-foreground hover:border-primary/30 hover:text-foreground",
                )}
              >
                {f.label}
                {count ? ` ${count}` : ""}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setSort((s) => (s === "desc" ? "asc" : "desc"))}
            title={sort === "desc" ? "最新在前，点击切换为最早在前" : "最早在前，点击切换为最新在前"}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary/30 hover:text-foreground"
          >
            <ArrowDownWideNarrow className="h-3.5 w-3.5" />
            {sort === "desc" ? "最新在前" : "最早在前"}
          </button>
        </div>

        {current ? (
          /* -------- 大图预览 -------- */
          <div className="flex min-h-0 flex-1 flex-col bg-background">
            <div className="flex shrink-0 items-center gap-2 px-4 py-2 text-xs text-muted-foreground">
              <span className="rounded-full border border-border bg-secondary/60 px-2 py-0.5">
                {isVideoUrl(current.url)
                  ? "视频"
                  : current.kind === "generated"
                    ? "生成图片"
                    : "上传图片"}
              </span>
              <span>{formatFullTime(current.createdAt)}</span>
              <span className="ml-auto tabular-nums">
                {(previewIdx ?? 0) + 1} / {list.length}
              </span>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
              {isVideoUrl(current.url) ? (
                <video
                  src={current.url}
                  controls
                  playsInline
                  className="max-h-full max-w-full rounded-lg bg-black object-contain"
                />
              ) : (
                <img
                  src={current.url}
                  alt={current.caption || "会话图片"}
                  className="max-h-full max-w-full rounded-lg object-contain"
                />
              )}
              <button
                type="button"
                aria-label="上一张"
                onClick={() =>
                  setPreviewIdx((i) =>
                    i == null ? i : (i - 1 + list.length) % list.length,
                  )
                }
                className="absolute left-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow transition hover:text-primary active:scale-95"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="下一张"
                onClick={() =>
                  setPreviewIdx((i) => (i == null ? i : (i + 1) % list.length))
                }
                className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow transition hover:text-primary active:scale-95"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            {current.caption ? (
              <p className="line-clamp-3 shrink-0 whitespace-pre-wrap px-4 py-2 text-xs leading-relaxed text-muted-foreground">
                {current.caption}
              </p>
            ) : null}
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 border-t border-border/60 px-3 py-2.5">
              <button
                type="button"
                onClick={() => void downloadImage(current)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs text-foreground transition hover:border-primary/35 hover:text-primary active:scale-95"
              >
                <Download className="h-3.5 w-3.5" />
                下载
              </button>
              <button
                type="button"
                onClick={() => void copyImage(current)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs text-foreground transition hover:border-primary/35 hover:text-primary active:scale-95"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "已复制" : "复制图片"}
              </button>
              <button
                type="button"
                onClick={() => onLocate(current)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs text-foreground transition hover:border-primary/35 hover:text-primary active:scale-95"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                定位到原消息
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(current)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition active:scale-95",
                  current.favorite
                    ? "border-primary/45 bg-primary/15 text-primary"
                    : "border-border bg-secondary/60 text-foreground hover:border-primary/35 hover:text-primary",
                )}
              >
                <Heart
                  className={cn("h-3.5 w-3.5", current.favorite && "fill-primary")}
                />
                {current.favorite ? "已收藏" : "收藏"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirmDelete) {
                    setConfirmDelete(true)
                    window.setTimeout(() => setConfirmDelete(false), 3000)
                    return
                  }
                  setConfirmDelete(false)
                  onDelete(current)
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition active:scale-95",
                  confirmDelete
                    ? "border-destructive/60 bg-destructive/15 text-destructive"
                    : "border-border bg-secondary/60 text-foreground hover:border-destructive/40 hover:text-destructive",
                )}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmDelete ? "再点一次确认删除" : "删除"}
              </button>
              <button
                type="button"
                aria-label="关闭大图"
                onClick={() => setPreviewIdx(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground transition hover:text-foreground active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : list.length ? (
          /* -------- 缩略图网格 -------- */
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {list.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => {
                    setPreviewIdx(idx)
                    setConfirmDelete(false)
                  }}
                  className="group relative aspect-square overflow-hidden rounded-lg border border-border/70 bg-secondary/50 transition hover:border-primary/40 focus-visible:shadow-[var(--focus-ring)]"
                >
                  {isVideoUrl(img.url) ? (
                    <>
                      <video
                        src={img.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white shadow">
                          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </span>
                      </span>
                    </>
                  ) : (
                    <img
                      src={thumbUrl(img.url, 300)}
                      alt={img.caption || (img.kind === "generated" ? "生成图片" : "上传图片")}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                    />
                  )}
                  {img.favorite ? (
                    <span className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-card/90 text-primary shadow-sm">
                      <Heart className="h-3 w-3 fill-primary" />
                    </span>
                  ) : null}
                  <span className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/55 to-transparent px-1.5 pb-1 pt-3 text-left text-[10px] text-white opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">
                    {img.kind === "generated" ? "生成" : "上传"} ·{" "}
                    {formatFullTime(img.createdAt).slice(5)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* -------- 空状态 -------- */
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground">
              <ImageOff className="h-6 w-6" />
            </span>
            <p className="text-sm font-medium text-foreground">
              {filter === "all"
                ? "这个对话还没有图片"
                : `没有符合条件的图片（${FILTERS.find((f) => f.id === filter)?.label ?? ""}）`}
            </p>
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              在聊天里让她返图、发送或上传图片后，都会自动收进这里；换设备登录也能看到。
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
