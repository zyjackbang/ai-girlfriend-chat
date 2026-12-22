import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * 生成 COS 数据万象缩略图 URL：列表/气泡里的小图位用几百像素宽的 webp，
 * 体积能降到原图百分之一，手机端读图不再卡。
 * 只给「无 query 的 http(s) 直链」加参数——带签名的链接加参数会破坏签名；
 * 站内路径 / data: 原样返回。实测 rh-images-switch 域名支持 imageView2。
 */
export function thumbUrl(url: string, width = 600): string {
  if (!/^https?:\/\//.test(url)) return url
  if (url.includes("?")) return url
  if (isVideoUrl(url)) return url
  return `${url}?imageView2/2/w/${width}/format/webp`
}

/** 媒体直链是否是视频（按扩展名判断，容忍 query/hash）。
 *  /video 返视频与图片都落进消息的 imageUrls，渲染时靠它分流到 <video>/<img>。 */
export function isVideoUrl(url: string): boolean {
  if (typeof url !== "string") return false
  return /\.(mp4|mov|m4v|webm|mkv)(?:[?#]|$)/i.test(url)
}
