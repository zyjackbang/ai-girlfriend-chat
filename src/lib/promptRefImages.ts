import { getPocketBaseUrl, pb } from "@/lib/pb"
import {
  decodeRhToken,
  getRhAccessToken,
  vibexAuthHeaders,
} from "@/lib/rhLogin"

export type PromptRefImage = {
  id: string
  image_url: string
  /** 完整资源地址冗余保存，避免较长 CDN 地址被字段长度限制截断 */
  asset_url?: string
  asset_key?: string
  file_name?: string
  source?: string
  note?: string
  owner_id?: string
  created?: string
  updated?: string
}

export function currentOwnerId(): string {
  return String(decodeRhToken()?.sub || "").trim()
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...vibexAuthHeaders(),
  }
  if (pb.authStore.token) headers.Authorization = pb.authStore.token
  const rh = getRhAccessToken()
  if (rh) headers["X-RH-Access-Token"] = rh
  return headers
}

function baseUrl(): string {
  return `${getPocketBaseUrl()}/api/prompt_ref_images`
}

function loginRequiredError(message = "请先登录后再操作参考图历史") {
  return Object.assign(new Error(message), {
    code: "rh_login_required",
    status: 412,
  })
}

/** 等登录态解析出 userId（沙箱域兑换用户信息可能略晚于 token） */
export async function waitForOwnerId(timeoutMs = 4000): Promise<string> {
  const start = Date.now()
  let owner = currentOwnerId()
  if (owner) return owner
  if (!getRhAccessToken()) return ""
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 200))
    owner = currentOwnerId()
    if (owner) return owner
  }
  return currentOwnerId()
}

export function normalizePromptRefImageUrl(raw: string): string {
  const s = String(raw || "").trim()
  if (!s) return ""
  // 协议相对地址补全
  const absolute = s.startsWith("//") ? `https:${s}` : s
  if (/^(?:blob:|data:)/i.test(absolute)) return ""
  try {
    const url = new URL(absolute)
    if (url.protocol !== "https:" && url.protocol !== "http:") return ""

    // RH 上传返回的是 24 小时 COS 签名地址；同一资源可通过稳定 CDN 域名长期访问。
    // 入库前切换到稳定域名并移除签名参数，避免刷新、重新登录或跨设备后失链。
    if (
      url.hostname ===
        "rh-images-switch-1252422369.cos.ap-guangzhou.myqcloud.com" ||
      url.hostname === "rh-images-switch.xiaoyaoyou.com"
    ) {
      url.protocol = "https:"
      url.hostname = "rh-images-switch.xiaoyaoyou.com"
      url.port = ""
      url.search = ""
      url.hash = ""
    }

    return url.toString()
  } catch {
    return ""
  }
}

export async function listPromptRefImages(opts?: {
  page?: number
  perPage?: number
  source?: string
}): Promise<{ items: PromptRefImage[]; totalItems: number }> {
  const owner = (await waitForOwnerId()) || currentOwnerId()
  if (!owner) {
    if (!getRhAccessToken()) throw loginRequiredError("请先登录后再查看历史图片")
    throw loginRequiredError("登录信息未就绪，请稍后再打开历史，或重新登录")
  }

  const q = new URLSearchParams()
  q.set("owner_id", owner)
  if (opts?.page) q.set("page", String(opts.page))
  q.set("perPage", String(opts?.perPage ?? 60))
  if (opts?.source) q.set("source", opts.source)
  q.set("sort", "-created")

  const res = await fetch(`${baseUrl()}?${q.toString()}`, {
    method: "GET",
    credentials: "include",
    headers: authHeaders(),
  })
  if (res.status === 412 || res.status === 401) {
    throw loginRequiredError("请先登录后再查看历史图片")
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "")
    throw new Error(t || `加载历史失败 (${res.status})`)
  }
  const data = (await res.json()) as {
    items?: PromptRefImage[]
    totalItems?: number
  }
  const all = Array.isArray(data.items) ? data.items : []
  // 双保险：只保留本用户，并优先使用完整资源地址。
  const items = all
    .filter((it) => !it.owner_id || it.owner_id === owner)
    .map((it) => ({
      ...it,
      image_url: normalizePromptRefImageUrl(it.asset_url || it.image_url),
    }))
    .filter((it) => Boolean(it.image_url))
  return {
    items,
    totalItems:
      typeof data.totalItems === "number" ? data.totalItems : items.length,
  }
}

export async function createPromptRefImage(body: {
  image_url: string
  file_name?: string
  source?: string
  note?: string
}): Promise<PromptRefImage> {
  const owner = (await waitForOwnerId()) || currentOwnerId()
  if (!owner) {
    if (!getRhAccessToken()) throw loginRequiredError("请先登录后再保存图片")
    throw loginRequiredError("登录信息未就绪，请重新登录后再上传")
  }

  const imageUrl = normalizePromptRefImageUrl(body.image_url)
  if (!imageUrl) {
    throw new Error("图片地址无效，无法保存到历史")
  }

  const res = await fetch(baseUrl(), {
    method: "POST",
    credentials: "include",
    headers: authHeaders(),
    body: JSON.stringify({
      image_url: imageUrl.slice(0, 1900),
      asset_url: imageUrl,
      asset_key: `${owner}/${Date.now()}-${body.file_name || "reference"}`,
      file_name: body.file_name || "",
      source: body.source || "upload",
      note: body.note || "",
      owner_id: owner,
    }),
  })
  if (res.status === 412 || res.status === 401) {
    throw loginRequiredError("请先登录后再保存图片")
  }
  if (!res.ok) {
    let detail = ""
    try {
      const j = (await res.json()) as { message?: string; error?: string }
      detail = j.message || j.error || ""
    } catch {
      detail = await res.text().catch(() => "")
    }
    throw new Error(detail || `保存历史失败 (${res.status})`)
  }
  return (await res.json()) as PromptRefImage
}

export async function deletePromptRefImage(id: string): Promise<void> {
  const owner = currentOwnerId()
  if (!owner && !getRhAccessToken()) {
    throw loginRequiredError("请先登录后再删除")
  }
  const res = await fetch(`${baseUrl()}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
    headers: authHeaders(),
  })
  if (res.status === 412 || res.status === 401) {
    throw loginRequiredError("请先登录后再删除")
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "")
    throw new Error(t || `删除失败 (${res.status})`)
  }
}
