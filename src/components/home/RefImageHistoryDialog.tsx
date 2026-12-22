import { useCallback, useEffect, useState } from "react"
import { Loader2, Trash2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  deletePromptRefImage,
  listPromptRefImages,
  type PromptRefImage,
} from "@/lib/promptRefImages"
import {
  isExpiringImageUrl,
  persistExpiringImages,
} from "@/lib/photoPersist"
import { cn, thumbUrl } from "@/lib/utils"

type RefImageHistoryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (item: PromptRefImage) => void
}

export function RefImageHistoryDialog({
  open,
  onOpenChange,
  onPick,
}: RefImageHistoryDialogProps) {
  const [items, setItems] = useState<PromptRefImage[]>([])
  const [loading, setLoading] = useState(false)
  const [errorText, setErrorText] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorText("")
    try {
      const res = await listPromptRefImages({ page: 1, perPage: 60 })
      setItems(res.items)
      // 旧记录里可能残留 24h 签名链（早期入库时未转存）：后台补转永久链，
      // 成功后就地替换显示，避免历史图过期裂图（不阻塞列表展示）
      const expiring = res.items
        .map((it) => it.image_url)
        .filter((u) => isExpiringImageUrl(u))
      if (expiring.length) {
        void persistExpiringImages(expiring).then((map) => {
          if (!Object.keys(map).length) return
          setItems((prev) =>
            prev.map((it) =>
              map[it.image_url] ? { ...it, image_url: map[it.image_url] } : it,
            ),
          )
        })
      }
      if (!res.items.length) {
        // 空列表不报错；文案由下方 empty 状态展示
      }
    } catch (err) {
      const anyErr = err as { code?: string; message?: string }
      const msg =
        anyErr?.code === "rh_login_required"
          ? "请先登录后再查看历史上传"
          : err instanceof Error
            ? err.message
            : "加载失败"
      setErrorText(msg)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      await deletePromptRefImage(id)
      setItems((prev) => prev.filter((x) => x.id !== id))
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "删除失败")
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-hidden border-border bg-card text-foreground sm:max-w-lg sm:rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display title-ink-solid !inline-flex">
            上传历史
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            已跟账号永久保存的参考图，换设备登录后也能点选调用
          </DialogDescription>
        </DialogHeader>

        {errorText ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorText}
          </p>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            加载中…
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            还没有保存过的参考图。请先登录，再用「+」选图或剪贴板上传，成功后会自动进历史。
          </div>
        ) : (
          <div className="grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-border/80 bg-background shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => {
                    onPick(item)
                    onOpenChange(false)
                  }}
                  className="h-full w-full focus-visible:shadow-[var(--focus-ring)]"
                  title={item.file_name || "选用此图"}
                >
                  <img
                    src={thumbUrl(item.image_url, 300)}
                    alt={item.file_name || "参考图"}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                  />
                </button>
                <button
                  type="button"
                  aria-label="删除"
                  disabled={deletingId === item.id}
                  onClick={() => void handleDelete(item.id)}
                  className={cn(
                    "absolute right-1 top-1 inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background/90 text-muted-foreground opacity-0 shadow-sm transition group-hover:opacity-100 hover:text-destructive",
                    deletingId === item.id && "opacity-100",
                  )}
                >
                  {deletingId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
