import { getPocketBaseUrl, pb } from "@/lib/pb"
import {
  decodeRhToken,
  getRhAccessToken,
  vibexAuthHeaders,
} from "@/lib/rhLogin"
import { waitForOwnerId } from "@/lib/promptRefImages"

export type HomeSessionCloudRecord = {
  id: string
  rh_user_id: string
  snapshot: unknown
  client_saved_at?: number
  created?: string
  updated?: string
}

/** 轻量探测结果：不含 snapshot，只有最新一条的元信息 */
export type HomeSessionBrief = {
  id: string
  client_saved_at: number
  updated: string
}

export function currentRhUserId(): string {
  return decodeRhToken()?.sub || ""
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
  return `${getPocketBaseUrl()}/api/home_sessions`
}

/**
 * 拉取当前账号名下所有会话快照（按 updated 倒序）。
 * 历史版本可能留下多条记录，调用方负责把它们合并进主记录后清理多余的。
 */
export async function fetchHomeSessionCloudRecords(
  opts: { brief?: boolean } = {},
): Promise<HomeSessionCloudRecord[]> {
  let owner = currentRhUserId()
  if (!owner && getRhAccessToken()) {
    owner = (await waitForOwnerId(4000)) || currentRhUserId()
  }
  if (!owner) return []

  const q = new URLSearchParams({
    rh_user_id: owner,
    page: "1",
    perPage: "50",
    sort: "-updated",
  })
  // 轻量探测：服务端只回元信息不回 snapshot
  if (opts.brief) q.set("brief", "1")
  const res = await fetch(`${baseUrl()}?${q.toString()}`, {
    method: "GET",
    credentials: "include",
    headers: authHeaders(),
  })
  if (res.status === 412) {
    throw Object.assign(new Error("请先登录后再同步历史"), {
      code: "rh_login_required",
    })
  }
  if (res.status === 429) {
    throw Object.assign(new Error("同步太频繁，稍后自动重试"), {
      code: "rate_limited",
    })
  }
  if (!res.ok) {
    throw new Error(`同步历史失败 (${res.status})`)
  }
  const data = (await res.json()) as {
    items?: HomeSessionCloudRecord[]
  }
  return Array.isArray(data.items) ? data.items : []
}

/**
 * 轻量探测：只拿账号最新一条记录的元信息（不下载 snapshot 整包）。
 * 后台对账先用它判断云端到底有没有变，没变就不做全量同步。
 */
export async function fetchHomeSessionLatestBrief(): Promise<HomeSessionBrief | null> {
  const items = (await fetchHomeSessionCloudRecords({ brief: true })) as Array<
    HomeSessionBrief & { snapshot?: unknown }
  >
  const head = items[0]
  if (!head) return null
  return {
    id: head.id,
    client_saved_at: Number(head.client_saved_at) || 0,
    updated: String(head.updated || ""),
  }
}

/** 删除当前账号名下多余的快照记录（内容已合并进主记录后调用） */
export async function deleteHomeSessionCloud(id: string): Promise<void> {
  if (!id) return
  const res = await fetch(
    `${baseUrl()}/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      credentials: "include",
      headers: authHeaders(),
    },
  )
  if (!res.ok && res.status !== 404) {
    throw new Error(`清理云端历史失败 (${res.status})`)
  }
}

/** 创建或更新当前账号会话快照 */
export async function upsertHomeSessionCloud(opts: {
  recordId?: string | null
  snapshot: unknown
  clientSavedAt: number
}): Promise<HomeSessionCloudRecord> {
  let owner = currentRhUserId()
  if (!owner && getRhAccessToken()) {
    owner = (await waitForOwnerId(4000)) || currentRhUserId()
  }
  if (!owner) {
    throw Object.assign(new Error("请先登录后再同步历史"), {
      code: "rh_login_required",
    })
  }

  const body = {
    rh_user_id: owner,
    snapshot: opts.snapshot,
    client_saved_at: opts.clientSavedAt,
  }

  if (opts.recordId) {
    const res = await fetch(
      `${baseUrl()}/${encodeURIComponent(opts.recordId)}`,
      {
        method: "PATCH",
        credentials: "include",
        headers: authHeaders(),
        body: JSON.stringify(body),
      },
    )
    if (res.status === 404) {
      // 记录不存在则新建
      return upsertHomeSessionCloud({
        recordId: null,
        snapshot: opts.snapshot,
        clientSavedAt: opts.clientSavedAt,
      })
    }
    if (res.status === 412) {
      throw Object.assign(new Error("请先登录后再同步历史"), {
        code: "rh_login_required",
      })
    }
    if (res.status === 429) {
      throw Object.assign(new Error("同步太频繁，稍后自动重试"), {
        code: "rate_limited",
      })
    }
    if (!res.ok) {
      const t = await res.text().catch(() => "")
      throw new Error(t || `保存云端历史失败 (${res.status})`)
    }
    return (await res.json()) as HomeSessionCloudRecord
  }

  const res = await fetch(baseUrl(), {
    method: "POST",
    credentials: "include",
    headers: authHeaders(),
    body: JSON.stringify(body),
  })
  if (res.status === 412) {
    throw Object.assign(new Error("请先登录后再同步历史"), {
      code: "rh_login_required",
    })
  }
  if (res.status === 429) {
    throw Object.assign(new Error("同步太频繁，稍后自动重试"), {
      code: "rate_limited",
    })
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "")
    throw new Error(t || `保存云端历史失败 (${res.status})`)
  }
  return (await res.json()) as HomeSessionCloudRecord
}
