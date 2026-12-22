import { pb, getPocketBaseUrl } from "@/lib/pb"
import { getRhAccessToken, vibexAuthHeaders } from "@/lib/rhLogin"

/**
 * 图片链接永久化：
 * - RH 媒体库上传返回的是带签名的 COS 链接（约 24h 过期），但 bucket 本身公读，
 *   把域名换成永久 CDN 域名、去掉签名 query 即得永久直链（已实测验证）。
 * - 无 query 的永久链还能叠加 COS 缩略图参数（thumbUrl），手机端加载大幅提速。
 */
export function toPermanentRhUrl(url: string): string {
  const m = url.match(
    /^https:\/\/rh-images-switch[^/]*\.cos\.[^/]+\/([^?#]+)/,
  )
  if (m) return `https://rh-images-switch.xiaoyaoyou.com/${m[1]}`
  return url
}

function buildPersistHeaders(): Record<string, string> {
  // 与 aigc.ts / userSettings.ts 同一套鉴权口径：缺了 vibex 头 / RH 令牌时
  // 服务端拿不到 RH key，转存会稳定 412，每张生成图都落回 24h 签名链——
  // 过期即"被删"的根因之一
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...vibexAuthHeaders(),
  }
  if (pb.authStore.token) headers.Authorization = pb.authStore.token
  const rh = getRhAccessToken()
  if (rh) headers["X-RH-Access-Token"] = rh
  return headers
}

/**
 * 把外部时效性出图链接（如返图 ark TOS 签名链，24h 过期）经服务端转存到
 * RH 媒体库，返回公读永久直链。任何失败返回 null（调用方回退原链接，不阻塞投递）。
 */
export async function persistRemoteImage(
  url: string,
): Promise<string | null> {
  try {
    const res = await fetch(`${getPocketBaseUrl()}/api/media/persist`, {
      method: "POST",
      credentials: "include",
      headers: buildPersistHeaders(),
      body: JSON.stringify({ url }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { url?: string }
    return typeof data?.url === "string" && data.url.startsWith("https://")
      ? data.url
      : null
  } catch {
    return null
  }
}

/* ---------------- 过期签名链补救（启动后台扫描） ---------------- */

const SWEEP_LOG_KEY = "h3-img-sweep-v1"
/** 死链找回账本：源链已过期时按出图历史找回，同一条链接 12h 内只试一次 */
const RECOVER_LOG_KEY = "h3-img-recover-v1"
/** 同一条链接两次补转的最小间隔：失败过也别每次启动都打服务端 */
const SWEEP_RETRY_GAP_MS = 12 * 60 * 60 * 1000

/** 是否像"会过期的签名链"：出图 ark TOS（volces）与带签名的 COS 下载链 */
export function isExpiringImageUrl(url: string): boolean {
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) return false
  if (/xiaoyaoyou\.com/i.test(url)) return false // 已是永久直链
  if (/volces\.com/i.test(url)) return true
  return (
    /myqcloud\.com/i.test(url) &&
    /[?&](q-sign-algorithm|q-signature|x-amz-signature|signature)=/i.test(url)
  )
}

/** 解析签名时间戳 20260921T120000Z → 毫秒（解析不了返回 null） */
function parseSignStamp(s: string): number | null {
  const m = s.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/)
  if (!m) return null
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
}

/**
 * 签名链的过期时刻（毫秒）；解析不出返回 null（按未过期处理，走原有补转流程）。
 * 覆盖三家签名格式：COS q-sign-time、volces TOS X-Tos-Date/Expires、S3 X-Amz。
 */
export function signedUrlExpiresAt(url: string): number | null {
  if (typeof url !== "string") return null
  // COS：q-sign-time=起-止（取止）
  const cos = url.match(/[?&]q-sign-time=[^&]*?-(\d{8}T\d{6}Z)/i)
  if (cos) return parseSignStamp(cos[1])
  // volces TOS v4：X-Tos-Date + X-Tos-Expires（秒）
  const tosDate = url.match(/[?&]X-Tos-Date=(\d{8}T\d{6}Z)/i)
  const tosExp = url.match(/[?&]X-Tos-Expires=(\d+)/i)
  if (tosDate && tosExp) {
    const t = parseSignStamp(tosDate[1])
    return t == null ? null : t + Number(tosExp[1]) * 1000
  }
  // S3 风格：X-Amz-Date + X-Amz-Expires（秒）
  const amzDate = url.match(/[?&]X-Amz-Date=(\d{8}T\d{6}Z)/i)
  const amzExp = url.match(/[?&]X-Amz-Expires=(\d+)/i)
  if (amzDate && amzExp) {
    const t = parseSignStamp(amzDate[1])
    return t == null ? null : t + Number(amzExp[1]) * 1000
  }
  // 老式 Expires=epoch 秒
  const legacy = url.match(/[?&]Expires=(\d{9,})(?=&|$)/i)
  if (legacy) return Number(legacy[1]) * 1000
  return null
}

/**
 * 签名是否已经过期（留 60s 余量）。过期的源链服务端必然拉不到图，
 * 再打转存接口只会白吃一个错误响应——本地判死，直接走历史找回路径。
 */
export function isExpiredSignedUrl(url: string): boolean {
  const exp = signedUrlExpiresAt(url)
  return exp != null && exp - 60_000 <= Date.now()
}

/** 深度遍历任意 JSON 结构，收集所有像过期签名链的字符串（去重） */
export function collectExpiringImageUrls(root: unknown): string[] {
  const found = new Set<string>()
  const walk = (v: unknown, depth: number) => {
    if (depth > 12 || v == null) return
    if (typeof v === "string") {
      if (isExpiringImageUrl(v)) found.add(v)
      return
    }
    if (Array.isArray(v)) {
      for (const item of v) walk(item, depth + 1)
      return
    }
    if (typeof v === "object") {
      for (const val of Object.values(v as Record<string, unknown>))
        walk(val, depth + 1)
    }
  }
  walk(root, 0)
  return [...found]
}

/** 结构里还剩几条会过期的签名链（合并两端快照时挑「图链更健康」的一端用） */
export function countExpiringImageUrls(root: unknown): number {
  return collectExpiringImageUrls(root).length
}

/** 死链找回节流：返回现在允许尝试找回的链接子集（先记账再返回，12h 内不重试） */
export function pickRecoverDue(urls: string[], limit = 8): string[] {
  if (!urls.length) return []
  const log = readLog(RECOVER_LOG_KEY)
  const now = Date.now()
  const due = urls
    .filter((u) => !log[u] || now - log[u] > SWEEP_RETRY_GAP_MS)
    .slice(0, limit)
  for (const u of due) log[u] = now
  writeLog(RECOVER_LOG_KEY, log)
  return due
}

/** 找回成功的链接移出账本（已被永久链替换，不该再出现在待找回名单里） */
export function clearRecoverLog(urls: string[]): void {
  if (!urls.length) return
  const log = readLog(RECOVER_LOG_KEY)
  let changed = false
  for (const u of urls) {
    if (log[u] != null) {
      delete log[u]
      changed = true
    }
  }
  if (changed) writeLog(RECOVER_LOG_KEY, log)
}

function readLog(key: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

function writeLog(key: string, log: Record<string, number>) {
  try {
    // 只留最近 200 条，防无限膨胀
    const entries = Object.entries(log)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 200)
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    /* ignore */
  }
}

function readSweepLog(): Record<string, number> {
  return readLog(SWEEP_LOG_KEY)
}

function writeSweepLog(log: Record<string, number>) {
  writeLog(SWEEP_LOG_KEY, log)
}

/**
 * 把一批过期签名链重新转存为永久链，返回 旧链→永久链 映射（只含成功的）。
 * 12h 内试过的链接跳过；串行转存避免瞬时打爆服务端。
 */
export async function persistExpiringImages(
  urls: string[],
  limit = 12,
): Promise<Record<string, string>> {
  const log = readSweepLog()
  const now = Date.now()
  const todo = urls
    .filter(
      (u) =>
        // 签名已过期的源链服务端拉不到图，不打接口（调用方按「补转失败」走找回）
        !isExpiredSignedUrl(u) &&
        (!log[u] || now - log[u] > SWEEP_RETRY_GAP_MS),
    )
    .slice(0, limit)
  if (!todo.length) return {}
  for (const u of todo) log[u] = now // 先记账再转存：并发/崩溃也不会重复打
  writeSweepLog(log)
  const map: Record<string, string> = {}
  for (const u of todo) {
    const permanent = await persistRemoteImage(u)
    if (permanent && permanent !== u) {
      map[u] = permanent
      delete log[u] // 成功的移出重试账本
    }
  }
  writeSweepLog(log)
  return map
}

/** 把结构里所有命中映射表的字符串就地替换（返回新结构，不改原对象） */
export function replaceUrlsDeep<T>(value: T, map: Record<string, string>): T {
  if (Object.keys(map).length === 0) return value
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return map[v] ?? v
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {}
      for (const [k, val] of Object.entries(v as Record<string, unknown>))
        out[k] = walk(val)
      return out
    }
    return v
  }
  return walk(value) as T
}
