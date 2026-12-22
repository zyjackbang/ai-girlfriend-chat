import { useEffect, useState } from "react"
import { ImageOff, UserRound } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * 角色头像：外链签名过期时不再破图空白——
 * 加载失败自动降级为占位图 + 提示语（编辑场景外层点击即可重传）。
 */
export function AvatarWithFallback({
  src,
  alt,
  className,
  brokenHint,
}: {
  src?: string
  alt: string
  className?: string
  /** 头像加载失败时的提示语（如「点头像重新上传」） */
  brokenHint?: string
}) {
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    setBroken(false)
  }, [src])

  if (!src) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-secondary/70 text-muted-foreground",
          className,
        )}
        aria-label={alt}
      >
        <UserRound className="h-1/3 max-h-8 min-h-4 w-auto opacity-60" />
      </div>
    )
  }
  if (broken) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-destructive/5 text-muted-foreground",
          className,
        )}
        aria-label={alt}
      >
        <div className="flex max-w-full flex-col items-center gap-1 px-2 text-center">
          <ImageOff className="h-5 w-5 opacity-70" />
          <span className="text-xs leading-tight">
            {brokenHint || "头像加载失败"}
          </span>
        </div>
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setBroken(true)}
      className={cn("object-cover", className)}
    />
  )
}
