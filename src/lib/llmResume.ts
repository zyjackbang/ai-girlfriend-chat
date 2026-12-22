import { pb, getPocketBaseUrl } from "@/lib/pb"
import { getRhAccessToken, vibexAuthHeaders } from "@/lib/rhLogin"

/**
 * 聊天生成任务恢复（任务单机制）：
 * 后端 LLM 任务表按 request_id 存结果，前端发起请求前先把「进行中的任务单」
 * （request_id + 会话/消息定位）落 localStorage。切页导致组件卸载、刷新、
 * 重进页面后，都能凭 request_id 续轮询认领结果——回复不再丢，也不再被
 * 误标成「生成已中断」。只轮询不重发，反复切页不会产生重复请求。
 */
export interface ActiveLlmJob {
  requestId: string
  model: string
  sessionId: string
  msgId: string
  startedAt: number
  /** 工作区：chat=聊天会话消息；h3=反推回合分支（msgId 即 branchId） */
  workspace?: "chat" | "h3"
  /** h3 任务专用：分支所在回合 id */
  turnId?: string
}

const KEY = "h3-active-llm-jobs-v1"
/** 任务单有效期：超过即认为后端早已终态/丢弃，不再续领 */
export const LLM_JOB_TTL_MS = 15 * 60 * 1000

export function isLlmJobFresh(createdAt: number): boolean {
  return (
    typeof createdAt === "number" &&
    createdAt > 0 &&
    Date.now() - createdAt < LLM_JOB_TTL_MS
  )
}

function readJobs(): ActiveLlmJob[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as ActiveLlmJob[]) : []
    if (!Array.isArray(list)) return []
    return list.filter(
      (j) =>
        j &&
        typeof j.requestId === "string" &&
        typeof j.msgId === "string" &&
        isLlmJobFresh(j.startedAt),
    )
  } catch {
    return []
  }
}

function writeJobs(jobs: ActiveLlmJob[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(jobs.slice(-40)))
  } catch {
    /* ignore */
  }
}

export function saveActiveLlmJob(job: ActiveLlmJob): void {
  const jobs = readJobs().filter((j) => j.requestId !== job.requestId)
  jobs.push(job)
  writeJobs(jobs)
}

export function removeActiveLlmJob(requestId: string): void {
  writeJobs(readJobs().filter((j) => j.requestId !== requestId))
}

export function listActiveLlmJobs(): ActiveLlmJob[] {
  return readJobs()
}

/** 该 request_id 是否仍有未过期的任务单（落盘管线判断 pending 能否续领用） */
export function hasFreshLlmJob(requestId: string): boolean {
  if (!requestId) return false
  return readJobs().some((j) => j.requestId === requestId)
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...vibexAuthHeaders(),
  }
  if (pb.authStore.token) headers.Authorization = pb.authStore.token
  const rh = getRhAccessToken()
  if (rh) headers["X-RH-Access-Token"] = rh
  return headers
}

export interface LlmJobResult {
  status: "success" | "failed" | "running" | "not_found"
  text: string
  error?: string
}

/** 单次查询任务状态；扁平路由 404 时降级老代际按模型路由（与 llm.ts 口径一致） */
export async function pollLlmJobOnce(
  model: string,
  requestId: string,
): Promise<LlmJobResult> {
  const base = getPocketBaseUrl()
  const urls = [
    `${base}/api/llm/poll`,
    `${base}/api/llm/${encodeURIComponent(model)}/poll`,
  ]
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: buildHeaders(),
        body: JSON.stringify({ request_id: requestId }),
      })
      if (res.status === 404) continue // 换下一条代际路由
      if (res.status === 412)
        return { status: "failed", text: "", error: "rh_login_required" }
      if (!res.ok) return { status: "running", text: "" }
      const data = (await res.json().catch(() => ({}))) as {
        status?: string
        text?: string
        error?: string
      }
      return {
        status:
          data.status === "success" || data.status === "failed"
            ? data.status
            : "running",
        text: data.text || "",
        error: data.error || "",
      }
    } catch {
      return { status: "running", text: "" } // 网络抖动：按仍在跑处理，下轮再查
    }
  }
  return { status: "not_found", text: "" }
}

/** 持续轮询直到终态（成功/失败/任务不存在/超时） */
export async function awaitLlmJob(
  model: string,
  requestId: string,
  opts?: { intervalMs?: number; timeoutMs?: number },
): Promise<LlmJobResult> {
  const interval = opts?.intervalMs ?? 3000
  const deadline = Date.now() + (opts?.timeoutMs ?? LLM_JOB_TTL_MS)
  let notFound = 0
  for (;;) {
    const r = await pollLlmJobOnce(model, requestId)
    if (r.status === "success" || r.status === "failed") return r
    if (r.status === "not_found") {
      notFound += 1
      if (notFound >= 3) return r // 请求从未到达后端：真失败，不再等
    } else {
      notFound = 0
    }
    if (Date.now() >= deadline)
      return { status: "failed", text: "", error: "timeout" }
    await new Promise((res) => setTimeout(res, interval))
  }
}
