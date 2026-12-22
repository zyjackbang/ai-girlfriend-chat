/**
 * RunningHub 海外版（www.runninghub.ai）用户自有 Key 调用客户端。
 *
 * 与平台内置 aigc 通道的区别：这里用用户自己建的 Key，费用扣用户自己的海外账号；
 * 请求全部经本站后端 /api/rh-global/* 转发（Key 不直连第三方、不落服务端日志），
 * 前端也不允许裸 fetch 第三方域名。
 *
 * **两把 Key 按平台规则分工，不可互换**（2026-11-21 实测复核）：
 * - 企业级共享 Key（apiType=SHARED）→ 标准模型端点 `/openapi/v2/...`
 *   万相 3.0 / Seedance 全系 / 豆包 Seedream 图生图，走 runRhgStandard
 * - 消费级会员 Key（apiType=NORMAL）→ AI 应用 `/task/openapi/ai-app/run`
 *   Seedream 5 Pro 积分版 / 万相 2.2 积分版 / Qwen 改图 / Krea2 文生图，走 runRhgApp
 * 消费级 Key 调标准端点会回 1014「标准模型API仅限企业级-共享API Key调用」。
 *
 * **积分与美元钱包不是同一个扣费池**：消费级 AI 应用扣积分；标准模型按账号
 * 计费版本与预检币种收费。当前旧钱包账号的 Seedream 预检为 USD 0.02、
 * estimatedPoint=null，账号有 4 万多积分但美元余额仅 $0.0098 时真实提交回 605，
 * 积分不变——所以标准模型的额度检查必须看美元余额，不能拿积分余额代替。
 */
import { getPocketBaseUrl } from "@/lib/pb"

/** 消费级 AI 应用白名单（与后端白名单一致） */
export const RHG_AI_APP = {
  /** Qwen 图片编辑（图生图：参考图 + 提示词）——高速档应用 */
  qwenImageEdit: "2111446605093482497",
  /** Qwen 图片编辑——质量档应用（同款改图工作流，出片质量优先、耗时更长） */
  qwenImageEditQuality: "2110558790989910017",
  /** Krea2 文生图（只吃提示词，不传参考图） */
  krea2TextToImage: "2113198124503511041",
  /** Wan2.2 图生视频（单图 + 提示词 + 时长）。企业级标准端点额度池为空时，
   *  万相视频改走这个 AI 应用，消费级 Key 扣账号积分，2026-11-21 实测出片成功 */
  wan22ImageToVideo: "2011329042733080577",
  /** Seedream 5 Pro 多图编辑（官方 RH 应用）：消费级 Key 扣积分，
   *  给没有美元余额、但账号有积分的用户提供 Seedream 可用通道 */
  seedreamV5ProImageEdit: "2075192862748266498",
} as const

/** Qwen 改图应用档位：fast=高速档（原应用，缺省）；quality=质量档（新应用） */
export type QwenAppMode = "fast" | "quality"
export const QWEN_APP_MODE_DEFAULT: QwenAppMode = "fast"
export const QWEN_APP_MODE_OPTIONS: Array<{
  id: QwenAppMode
  label: string
  hint: string
}> = [
  { id: "fast", label: "高速档", hint: "出片快，日常改图够用" },
  { id: "quality", label: "质量档", hint: "出片更精细，等待更久" },
]

export function isQwenAppMode(v: unknown): v is QwenAppMode {
  return v === "fast" || v === "quality"
}

/** 企业级标准模型端点。与后端 rh_global.pb.js 里 /standard/run 的 ALLOW 白名单
 *  一一对应——加端点两边都要加，否则前端发了后端回 endpoint_not_allowed。
 *  这些端点只认企业级共享 Key（消费级回 1014）。 */
export const RHG_STANDARD_ENDPOINT = {
  /** 万相3.0 参考生视频：imageUrls 直吃公网 URL（图片/视频/音频参考），官方主推接法 */
  wan30ReferenceToVideo: "alibaba/wan-3.0/reference-to-video",
  /** 万相3.0 首帧图生视频：需先上传换内部 download_url，留作外链被拒时的兜底 */
  wan30ImageToVideo: "alibaba/wan-3.0/image-to-video",
  /** Seedance 2.5 Flash 全能参考视频（Token 版）。
   *  海外官方文档：/openapi/v2/bytedance/seedance-2.5-flash-token/multimodal-video */
  seedance25FlashMultimodal:
    "bytedance/seedance-2.5-flash-token/multimodal-video",
  /** Seedance 2.5 全能参考视频（Token 版） */
  seedance25Multimodal: "bytedance/seedance-2.5-global-token/multimodal-video",
  /** Seedance 2.0 全能参考视频（标准档） */
  seedance20Multimodal: "bytedance/seedance-2.0-global/multimodal-video",
  /** Seedance 2.0 Fast 全能参考视频（最快最省） */
  seedance20FastMultimodal:
    "bytedance/seedance-2.0-global-fast/multimodal-video",
} as const

/** 海外版 Key 获取页：企业级（共享 API）与消费级（会员）各一个入口。
 *  平台按 Key 类型分流——标准模型只认企业级、AI 应用用消费级，两把都要填 */
export const RHG_ENT_KEY_PORTAL_URL =
  "https://www.runninghub.ai/zh-cn/call-api/bill-task?tab=keys&type=shared"
export const RHG_CSM_KEY_PORTAL_URL =
  "https://www.runninghub.ai/zh-cn/call-api/bill-task?tab=keys&type=consumer"
/** 积分充值引导页（海外账单页，充的就是生成时扣的那笔积分） */
export const RHG_RECHARGE_URL =
  "https://www.runninghub.ai/zh-cn/call-api/bill-task?tab=keys&type=consumer"

export class RhGlobalError extends Error {
  code: string
  status?: number
  constructor(code: string, message: string, status?: number) {
    super(message)
    this.name = "RhGlobalError"
    this.code = code
    this.status = status
  }
}

type Json = Record<string, unknown>

async function rhgPost<T>(path: string, body: Json): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${getPocketBaseUrl()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    })
  } catch {
    throw new RhGlobalError("network_error", "网络不通，请求没发出去")
  }
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  const obj = (data ?? {}) as { error?: string; message?: string }
  if (!res.ok || obj.error) {
    const code = obj.error || `http_${res.status}`
    const msg = String(obj.message || `海外版服务异常（${res.status}）`)
    if (code === "key_required") throw new RhGlobalError("missing_key", "还没填写海外版 API Key")
    throw new RhGlobalError(code, msg, res.status)
  }
  return data as T
}

// ── Key 验证 ────────────────────────────────────────────────────────────────

export type RhgKeyStatus = {
  ok: boolean
  status: "ready" | "invalid_key" | string
  /** 钱包余额（USD）——旧钱包账号的标准模型调用扣这笔 */
  balance?: string
  /** 金币（旧字段，仅兼容保留） */
  coins?: string
  /** 积分余额——消费级 AI 应用与 NEW 积分账单的标准模型扣这笔 */
  points?: string
  /** 账单版本，NEW=积分账单 */
  billingVersion?: string
  apiType?: string
  message?: string
  /** 海外端账户状态原始字段，仅作排查兜底，不直接展示 */
  wallet?: Record<string, unknown>
}

export function checkRhGlobalKey(apiKey: string): Promise<RhgKeyStatus> {
  return rhgPost<RhgKeyStatus>("/api/rh-global/check", { apiKey: apiKey.trim() })
}

/** 额度检查统一看积分：带上平台计费标识后，标准模型与 AI 应用都按积分结算
 * （settleMode=POINT，2026-11-21 实测）。读不到积分数字一律放行交给上游判。 */
const RHG_MIN_POINTS = 0.01

export type RhgFunds = {
  /** 美元钱包余额：旧钱包账号的标准模型调用扣这笔 */
  money: number | null
  /** RH 币原文，仅作排查数据，不参与判定 */
  coins: number | null
  /** 积分余额原文：AI 应用与 NEW 积分账单的标准模型扣这笔 */
  points: string
  /** 积分余额数值；原文缺失或不是数字时为 null，调用方应放行不拦 */
  pointsValue: number | null
  /** NEW=积分账单；空/旧版本按美元钱包处理 */
  billingVersion: string
}

const rhgFundsCache = new Map<string, { funds: RhgFunds; at: number }>()
const RHG_FUNDS_CACHE_MS = 60_000

/** 查海外账号额度，带 1 分钟缓存。失败抛 RhGlobalError，由调用方决定放行。
 *  两类 Key 挂同一账号时返回的额度字段一致；但两条通道的扣费池不同：
 *  标准模型按账号计费版本扣美元或积分，消费级 AI 应用扣积分。 */
export async function fetchRhgFunds(apiKey: string): Promise<RhgFunds> {
  const key = apiKey.trim()
  const hit = rhgFundsCache.get(key)
  if (hit && Date.now() - hit.at < RHG_FUNDS_CACHE_MS) return hit.funds
  const r = await checkRhGlobalKey(key)
  const moneyRaw = String(r.balance ?? "").trim()
  const coinsRaw = String(r.coins ?? "").trim()
  const parsedMoney = Number(moneyRaw)
  const parsedCoins = Number(coinsRaw)
  const pointsRaw = String(r.points ?? "").trim()
  const parsedPoints = Number(pointsRaw)
  const funds: RhgFunds = {
    money: moneyRaw !== "" && Number.isFinite(parsedMoney) ? parsedMoney : null,
    coins: coinsRaw !== "" && Number.isFinite(parsedCoins) ? parsedCoins : null,
    points: pointsRaw,
    pointsValue:
      pointsRaw !== "" && Number.isFinite(parsedPoints) ? parsedPoints : null,
    billingVersion: String(r.billingVersion || "").trim().toUpperCase(),
  }
  rhgFundsCache.set(key, { funds, at: Date.now() })
  return funds
}

export type RhgBillingChannel = "standard" | "consumer"

/** 提交前检查对应扣费池。标准模型的旧钱包账号必须看美元余额：
 * 2026-11-21 实测账号有 4 万多积分、美元余额仅 $0.0098 时，Seedream 最低档
 * 预检为 USD 0.02 / estimatedPoint=null，真实提交返回 605，积分一分未扣。
 * 返回 null = 可以往下走；返回文案 = 直接把这句话发给用户并终止本次生成。 */
export async function checkRhgOverseasFunds(
  apiKey: string,
  what: string,
  retryHint: string,
  channel: RhgBillingChannel = "standard",
): Promise<string | null> {
  let funds: RhgFunds
  try {
    funds = await fetchRhgFunds(apiKey)
  } catch {
    return null
  }
  // 带上平台计费标识后，标准模型与 AI 应用统一按积分结算（settleMode=POINT，
  // 2026-11-21 实测 5.5 扣 20 积分、美元不动），两条通道都看积分余额；
  // 读不到积分数字时放行，交给上游判。
  if (funds.pointsValue === null || funds.pointsValue >= RHG_MIN_POINTS) return null
  return rhgNoFundsText(what, retryHint, funds, channel)
}

/** 额度不足提示必须讲清实际扣费池，不能再拿「积分还有很多」误导用户。
 * 标准模型的旧钱包账号：美元余额不足就引导充美元；NEW 账单与 AI 应用才看积分。 */
export function rhgNoFundsText(
  what: string,
  retryHint: string,
  funds?: RhgFunds,
  channel: RhgBillingChannel = "standard",
): string {
  const keyLabel = channel === "consumer" ? "消费级会员 Key" : "企业级共享 Key"
  const pv = funds && funds.pointsValue !== null ? funds.pointsValue : null
  if (pv !== null && pv >= RHG_MIN_POINTS) {
    return `${what}没提交成功：上游返回了额度不足，但你的账号显示还有 ${pv} 积分，这一单上游没放行。请核对${keyLabel}与积分开通状态再试，${retryHint}`
  }
  const detail = pv !== null ? `（你的积分余额 ${pv}）` : ""
  return `${what}没提交成功：海外版账号的积分不够扣这一单${detail}。去 RunningHub 海外版给账号充积分，${retryHint}`
}

/** 上游 605 / insufficient 类错误的统一判读 */
export function isRhgInsufficientFunds(message: string): boolean {
  return /积分不足|余额不足|点数不足|充值|insufficient|balance/i.test(message)
}

// ── 企业级标准模型通道（万相3.0 / Seedance / Seedream 图生图）─────────────────
// 只认企业级共享 Key：消费级会员 Key 提交这些端点一律回 errorCode 1014，与额度无关。
// 下面这组函数是「海外路线」下视频与豆包改图的唯一出口，调用方在 useHome 的海外分支。

export type RhgSubmitResponse = {
  taskId?: string | number
  status?: string
  results?: RhgResultItem[]
  [k: string]: unknown
}

export type RhgResultItem = {
  url?: string
  outputUrl?: string
  outputType?: string
  text?: string
}

/** 平台计费标识：海外标准模型带上它才按积分结算（settleMode=POINT）。
 *  不带时上游默认按 Key 自身美元钱包计费，美元不足直接 605 拒单、任务不创建。
 *  2026-11-21 实测：同一把企业级 Key 调 dola-Seedream-5.5/image-to-image，
 *  带标识 → 扣 20 积分、美元 $0.0098 一分不动、出图成功；不带 → 605。
 *  字段与国内平台通道 aigc.pb.js 提交时注入的完全一致，保证国内外同构。 */
export const VIBEX_BILLING_FIELDS = {
  appCode: "vibex",
  vibexAppId: "app-da3d896c6ad045e8bcc1726d27e528a0",
} as const

export function runRhgStandard(
  apiKey: string,
  endpoint: string,
  payload: Json,
): Promise<RhgSubmitResponse> {
  return rhgPost<RhgSubmitResponse>("/api/rh-global/standard/run", {
    apiKey: apiKey.trim(),
    endpoint,
    // 计费标识放前、业务 payload 在后覆盖：所有标准模型调用统一走积分结算
    payload: { ...VIBEX_BILLING_FIELDS, ...payload },
  })
}

export function uploadRhgStandardImage(
  apiKey: string,
  imageUrl: string,
): Promise<{ ok: boolean; url: string }> {
  return rhgPost<{ ok: boolean; url: string }>(
    "/api/rh-global/standard/upload",
    { apiKey: apiKey.trim(), imageUrl },
  )
}

// ── 消费级 AI 应用 ───────────────────────────────────────────────────────────

export type RhgAppNode = {
  nodeId: string
  nodeName?: string
  fieldName: string
  fieldValue?: unknown
  fieldType?: string
  description?: string
  fieldData?: unknown
}

export function fetchRhgAppNodes(
  apiKey: string,
  webappId: string,
): Promise<RhgAppNode[]> {
  return rhgPost<{ ok: boolean; nodes: RhgAppNode[] }>(
    "/api/rh-global/aiapp/nodes",
    { apiKey: apiKey.trim(), webappId },
  ).then((r) => (Array.isArray(r.nodes) ? r.nodes : []))
}

export function uploadRhgAppImage(
  apiKey: string,
  imageUrl: string,
): Promise<{ ok: boolean; fileName: string }> {
  return rhgPost<{ ok: boolean; fileName: string }>(
    "/api/rh-global/aiapp/upload",
    { apiKey: apiKey.trim(), imageUrl },
  )
}

export async function runRhgApp(
  apiKey: string,
  webappId: string,
  nodeInfoList: Array<{ nodeId: string; fieldName: string; fieldValue: unknown }>,
  instanceType?: "default" | "plus",
): Promise<RhgSubmitResponse> {
  const parsed = await rhgPost<{
    code?: number
    msg?: string
    data?: { taskId?: string | number }
  }>("/api/rh-global/aiapp/run", {
    apiKey: apiKey.trim(),
    webappId,
    nodeInfoList,
    ...(instanceType && instanceType !== "default" ? { instanceType } : {}),
  })
  // 海外 AI 应用返回包一层 data：统一拍平成与标准模型一致的 { taskId }
  return { taskId: parsed.data?.taskId, raw: parsed }
}

// ── 统一轮询 ─────────────────────────────────────────────────────────────────

export type RhgPollResponse = {
  status?: string
  results?: RhgResultItem[]
  errorMessage?: string
  errorCode?: string
  usage?: { consumeMoney?: number; thirdPartyConsumeMoney?: number }
}

export function pollRhgTask(apiKey: string, taskId: string): Promise<RhgPollResponse> {
  return rhgPost<RhgPollResponse>("/api/rh-global/poll", {
    apiKey: apiKey.trim(),
    taskId,
  })
}

export type RhgFinalResult = {
  ok: boolean
  url?: string
  error?: string
  errorCode?: string
  cost?: number
}

const RHG_TERMINAL = new Set(["SUCCESS", "FAILED"])
const RHG_BUSY = new Set(["QUEUED", "RUNNING", "PENDING", ""])

/**
 * 提交后轮询到终态。submit 只负责创建任务；这里负责轮询，
 * 视频一般 1~5 分钟、图片 20~90 秒。超时不算失败（任务可能仍在跑），
 * 返回 timeout，调用方保留任务号稍后再领。
 */
export async function awaitRhgResult(
  apiKey: string,
  taskId: string,
  opts: {
    timeoutMs?: number
    intervalMs?: number
    onTick?: (elapsedMs: number, status: string) => void
  } = {},
): Promise<RhgFinalResult> {
  const timeoutMs = opts.timeoutMs ?? 5 * 60 * 1000
  const intervalMs = opts.intervalMs ?? 5000
  const start = Date.now()
  let lastStatus = ""
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => window.setTimeout(r, intervalMs))
    let polled: RhgPollResponse
    try {
      polled = await pollRhgTask(apiKey, taskId)
    } catch {
      // 单次网络抖动不放弃，继续轮
      continue
    }
    const status = String(polled.status || "").toUpperCase()
    lastStatus = status
    opts.onTick?.(Date.now() - start, status)
    if (status === "SUCCESS") {
      const item = polled.results?.find((x) => x.url || x.outputUrl)
      const url = item?.url || item?.outputUrl
      if (!url) return { ok: false, error: "成片地址缺失" }
      const cost =
        polled.usage?.consumeMoney ?? polled.usage?.thirdPartyConsumeMoney
      return { ok: true, url: String(url), ...(cost != null ? { cost: Number(cost) } : {}) }
    }
    if (status === "FAILED") {
      return {
        ok: false,
        error: String(polled.errorMessage || "生成失败").slice(0, 200),
        errorCode: String(polled.errorCode || ""),
      }
    }
    if (!RHG_TERMINAL.has(status) && !RHG_BUSY.has(status)) {
      // 未见过的中间态，按忙等处理
      lastStatus = status
    }
  }
  const err = new RhGlobalError("timeout", `生成超时（最后状态：${lastStatus || "未知"}），任务仍在后台跑`)
  return { ok: false, error: err.message, errorCode: "timeout" }
}

// ── AI 应用节点匹配与参数构造 ────────────────────────────────────────────────

/** 用户可改的节点值覆写：key = `${nodeId}:${fieldName}` → 值 */
export type RhgNodeOverrides = Record<string, string>

export function nodeOverrideKey(n: Pick<RhgAppNode, "nodeId" | "fieldName">): string {
  return `${n.nodeId}:${n.fieldName}`
}

function findNode(
  nodes: RhgAppNode[],
  predicates: Array<(n: RhgAppNode) => boolean>,
): RhgAppNode | undefined {
  for (const pred of predicates) {
    const hit = nodes.find(pred)
    if (hit) return hit
  }
  return undefined
}

/** 两个图片应用的比例下拉用的是同一套「完整选项文案」，
 *  裸比例（如 "3:4"）会被工作流拒收，必须映射成完整值 */
const APP_ASPECT_OPTIONS: Record<string, string> = {
  "1:1": "1:1 (Square)",
  "2:3": "2:3 (Portrait Photo)",
  "3:2": "3:2 (Photo)",
  "3:4": "3:4 (Portrait Standard)",
  "4:3": "4:3 (Standard)",
  "9:16": "9:16 (Portrait Widescreen)",
  "16:9": "16:9 (Widescreen)",
  "21:9": "21:9 (Ultrawide)",
}

/** 把用户选的裸比例映射成应用下拉的完整选项；
 *  应用选项集若变化导致映射不到，就从节点 fieldData 的 options 里按前缀找 */
function resolveAppAspect(node: RhgAppNode, bare: string): string {
  const direct = APP_ASPECT_OPTIONS[bare]
  if (direct) return direct
  // 兜底：解析节点 fieldData（形如 ["COMBO", {"options":[...]}]）按前缀匹配
  try {
    const fd = node.fieldData
    if (typeof fd === "string") {
      const parsed = JSON.parse(fd)
      const opts = parsed?.[1]?.options
      if (Array.isArray(opts)) {
        const hit = opts.find((o: unknown) => typeof o === "string" && o.startsWith(bare + " "))
        if (typeof hit === "string") return hit
      }
    }
  } catch {
    /* fall through */
  }
  return bare
}

function numOrString(v: string, node: RhgAppNode): number | string {
  if (node.fieldType === "FLOAT" || node.fieldType === "INT") {
    const n = Number(v)
    return Number.isFinite(n) ? n : v
  }
  return v
}

const isStringNode = (n: RhgAppNode) =>
  !n.fieldType || n.fieldType === "STRING" || n.fieldType === "TEXT"

/**
 * 把业务值映射进应用节点。节点的 fieldName 各应用不统一，
 * 按 fieldName / 描述关键词双通道匹配；匹配不到的参数不强行下发，
 * 保留应用自身默认值。
 */
/** 一个 LoRA 槽：名称（应用内 LoRA 文件名）+ 强度；名称留空表示该槽不换 LoRA */
export type RhgLoraSlot = { name: string; strength: number }

export function buildQwenEditNodeValues(
  nodes: RhgAppNode[],
  inputs: {
    prompt: string
    imageFileName: string
    aspectRatio: string
    megapixels: string
    refResolution: string
    loras?: RhgLoraSlot[]
  },
): Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> {
  const out: Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> = []
  // 提示词：STRING 型 prompt 节点
  const promptNode = findNode(nodes, [
    (n) => isStringNode(n) && /^prompt$/i.test(n.fieldName),
    (n) => isStringNode(n) && /提示词/.test(n.description || ""),
  ])
  // 主图：多个 IMAGE 输入时，应用默认填了图的那个才是主图（其余为可选多图槽，留 None）
  const imageNodes = nodes.filter((n) => n.fieldType === "IMAGE")
  const imageNode =
    imageNodes.find((n) => n.fieldValue && String(n.fieldValue) !== "None") ?? imageNodes[0]
  // 比例（LIST，值必须是完整选项文案）
  const aspectNode = findNode(nodes, [
    (n) => n.fieldType === "LIST" && /aspect.?ratio/i.test(n.fieldName),
    (n) => n.fieldType === "LIST",
  ])
  // 百万像素（FLOAT）
  const megaNode = findNode(nodes, [(n) => /mega/i.test(n.fieldName)])
  // 参考分辨率：该应用里 fieldName 是 "value" 的 INT 节点，靠描述区分
  const refResNode = findNode(nodes, [
    (n) =>
      (n.fieldType === "INT" || n.fieldType === "FLOAT") &&
      /参考分辨率|参考.*分辨|reference.*resolution/i.test(n.description || ""),
  ])
  if (promptNode)
    out.push({ nodeId: promptNode.nodeId, fieldName: promptNode.fieldName, fieldValue: inputs.prompt })
  if (imageNode)
    out.push({ nodeId: imageNode.nodeId, fieldName: imageNode.fieldName, fieldValue: inputs.imageFileName })
  if (aspectNode)
    out.push({
      nodeId: aspectNode.nodeId,
      fieldName: aspectNode.fieldName,
      fieldValue: resolveAppAspect(aspectNode, inputs.aspectRatio),
    })
  if (megaNode)
    out.push({
      nodeId: megaNode.nodeId,
      fieldName: megaNode.fieldName,
      fieldValue: numOrString(inputs.megapixels, megaNode),
    })
  if (refResNode)
    out.push({
      nodeId: refResNode.nodeId,
      fieldName: refResNode.fieldName,
      fieldValue: numOrString(inputs.refResolution, refResNode),
    })
  // LoRA：应用挂了多个 LoraLoaderModelOnly（同一 nodeId 下 lora_name 是 LORA 节点、
  // strength_model 是 FLOAT 节点）。用户 3 个槽先按名称命中已挂该 LoRA 的加载器，
  // 没命中的再占空闲加载器；所有没被点名的加载器强度一律压 0——应用自身默认可能
  // 带着非 0 LoRA（实测颗粒感 LoRA 默认 0.5），不下发覆盖它会偷偷生效
  const loraSlots = (inputs.loras ?? []).slice(0, QWEN_MAX_LORA_SLOTS).filter(
    (l) => l && l.name.trim(),
  )
  if (loraSlots.length) {
    const loraNameNodes = nodes
      .filter((n) => n.fieldType === "LORA" && n.fieldName === "lora_name")
      .sort((a, b) => Number(a.nodeId) - Number(b.nodeId))
    const targets = new Map<string, RhgLoraSlot>()
    // 第一轮：槽位名称与加载器当前挂载的 LoRA 精确一致 → 直接命中，保留挂载关系
    for (const slot of loraSlots) {
      const hit = loraNameNodes.find(
        (n) => !targets.has(n.nodeId) && String(n.fieldValue || "") === slot.name.trim(),
      )
      if (hit) targets.set(hit.nodeId, slot)
    }
    // 第二轮：还没安置的槽（用户换了新 LoRA）按 nodeId 顺序占空闲加载器
    const freeLoaders = loraNameNodes.filter((n) => !targets.has(n.nodeId))
    for (const slot of loraSlots) {
      const placed = Array.from(targets.values()).some((s) => s.name === slot.name)
      if (placed) continue
      const loader = freeLoaders.shift()
      if (loader) targets.set(loader.nodeId, slot)
    }
    const clampStrength = (v: number) =>
      Number.isFinite(v) ? Math.min(1, Math.max(0, Number(v.toFixed(2)))) : 0
    for (const [nodeId, slot] of targets) {
      out.push({ nodeId, fieldName: "lora_name", fieldValue: slot.name.trim() })
      out.push({ nodeId, fieldName: "strength_model", fieldValue: clampStrength(slot.strength) })
    }
    // 未被任何槽占用的加载器：只压强度，不换名称
    for (const n of loraNameNodes) {
      if (!targets.has(n.nodeId)) {
        out.push({ nodeId: n.nodeId, fieldName: "strength_model", fieldValue: 0 })
      }
    }
  }
  return out
}

export function buildKreaTextNodeValues(
  nodes: RhgAppNode[],
  inputs: { prompt: string; aspectRatio: string },
): Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> {
  const out: Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> = []
  // 该应用提示词写在 STRING 型 fieldName="value" 的多行文本节点
  const promptNode = findNode(nodes, [
    (n) => isStringNode(n) && /^prompt$/i.test(n.fieldName),
    (n) => isStringNode(n) && n.fieldName === "value",
    (n) => isStringNode(n) && /提示词|正向词/.test(n.description || ""),
  ])
  const aspectNode = findNode(nodes, [
    (n) => n.fieldType === "LIST" && /aspect.?ratio/i.test(n.fieldName),
    (n) => n.fieldType === "LIST",
  ])
  if (promptNode)
    out.push({ nodeId: promptNode.nodeId, fieldName: promptNode.fieldName, fieldValue: inputs.prompt })
  if (aspectNode)
    out.push({
      nodeId: aspectNode.nodeId,
      fieldName: aspectNode.fieldName,
      fieldValue: resolveAppAspect(aspectNode, inputs.aspectRatio),
    })
  return out
}

/** Qwen 改图可设置的 LoRA 槽位数 */
export const QWEN_MAX_LORA_SLOTS = 3

/** NSFW 改图专用 LoRA 全名（应用内默认挂载的就是它） */
export const QWEN_NSFW_LORA_NAME = "Qwen-Image-2.1 NSFW Image EditV2.safetensors"

/** Qwen 改图的默认参数（用户规格） */
export const QWEN_EDIT_DEFAULTS = {
  aspectRatio: "3:4",
  megapixels: "3",
  refResolution: "1472",
}

/** Qwen 改图默认 LoRA：槽 1 = NSFW EditV2 强度 0.8，其余两槽空 */
export const QWEN_DEFAULT_LORAS: RhgLoraSlot[] = [
  { name: QWEN_NSFW_LORA_NAME, strength: 0.8 },
  { name: "", strength: 0 },
  { name: "", strength: 0 },
]

/** 应用里当前挂着的 LoRA（设置里给候选，用户也可粘贴别的 LoRA 全名） */
export const QWEN_LORA_SUGGESTIONS = [
  "Qwen-Image-2.1 NSFW Image EditV2.safetensors",
  "QW21-真实颗粒感-grainscape_qwen21.safetensors",
  "lbxstyle-qwen-image-2.1-step-1890.safetensors",
  "cinematic_qwen21_2_c1-st5000.safetensors",
]

/** 清洗用户保存的 LoRA 设置：补齐 3 槽、名称去空格、强度夹到 0~1 */
export function normalizeLoraSlots(raw: unknown): RhgLoraSlot[] {
  const arr = Array.isArray(raw) ? raw : []
  return Array.from({ length: QWEN_MAX_LORA_SLOTS }, (_, i) => {
    const it = arr[i] as { name?: unknown; strength?: unknown } | undefined
    const name = typeof it?.name === "string" ? it.name.trim() : ""
    const s = Number(it?.strength)
    const strength = Number.isFinite(s) ? Math.min(1, Math.max(0, s)) : 0
    return { name, strength }
  })
}

/** Krea2 文生图默认参数 */
export const KREA2_DEFAULTS = {
  aspectRatio: "3:4",
}

/** 万相 3.0 图生视频默认参数（480p / 5s / 3:4） */
export const WAN30_DEFAULTS = {
  resolution: "480P",
  duration: "5",
  aspectRatio: "3:4",
}

export const WAN30_RESOLUTION_OPTIONS = ["480P", "720P", "1080P"]
export const WAN30_RATIO_OPTIONS = ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"]
export const WAN30_DURATION_OPTIONS = ["auto", "5", "8", "10", "15"]

// ── 高层业务封装：返图 / 返视频 ───────────────────────────────────────────────

/** 应用节点结构一次会话内基本不变，按应用缓存，避免每次出图都多拉一次节点 */
const appNodesCache = new Map<string, RhgAppNode[]>()

async function getAppNodesCached(csmKey: string, webappId: string): Promise<RhgAppNode[]> {
  const hit = appNodesCache.get(webappId)
  if (hit) return hit
  const nodes = await fetchRhgAppNodes(csmKey, webappId)
  if (!nodes.length) throw new RhGlobalError("app_no_nodes", "这个 AI 应用还没有可调用的参数，可能需要先在 RunningHub 网页上成功跑一次")
  appNodesCache.set(webappId, nodes)
  return nodes
}

/** Seedream 5 Pro 积分版：官方 RH 多图编辑应用的节点映射。
 * 只传实际要改的节点；未使用的可选图片槽显式置 None，避免应用示例图混进结果。 */
export function buildSeedreamEditNodeValues(
  nodes: RhgAppNode[],
  inputs: {
    prompt: string
    imageUrls: string[]
    width: number
    height: number
  },
): Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> {
  const out: Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> = []
  const promptNode = nodes.find(
    (n) => isStringNode(n) && /^prompt$/i.test(n.fieldName),
  )
  if (promptNode) {
    out.push({
      nodeId: promptNode.nodeId,
      fieldName: promptNode.fieldName,
      fieldValue: inputs.prompt,
    })
  }
  const imageNodes = nodes
    .filter((n) => n.fieldType === "IMAGE")
    .sort((a, b) => Number(a.nodeId) - Number(b.nodeId))
  const images = inputs.imageUrls.filter(Boolean).slice(0, imageNodes.length)
  imageNodes.forEach((n, index) => {
    out.push({
      nodeId: n.nodeId,
      fieldName: n.fieldName,
      fieldValue: images[index] || "None",
    })
  })
  for (const [fieldName, value] of [
    ["width", inputs.width],
    ["height", inputs.height],
  ] as const) {
    const n = nodes.find((node) => node.fieldName === fieldName)
    if (n) out.push({ nodeId: n.nodeId, fieldName: n.fieldName, fieldValue: value })
  }
  const resolutionNode = nodes.find((n) => n.fieldName === "resolution")
  if (resolutionNode) {
    out.push({
      nodeId: resolutionNode.nodeId,
      fieldName: resolutionNode.fieldName,
      fieldValue: "1k",
    })
  }
  return out
}

function seedreamDimensions(aspectRatio: string): { width: number; height: number } {
  if (aspectRatio === "16:9" || aspectRatio === "4:3" || aspectRatio === "3:2") {
    return { width: 1536, height: 1152 }
  }
  if (aspectRatio === "1:1") return { width: 1536, height: 1536 }
  return { width: 1152, height: 1536 }
}

export type RhgPhotoSubmitInput = {
  engine: "qwen-edit" | "krea2" | "seedream-app"
  csmKey: string
  prompt: string
  /** qwen-edit 必填：当前生效返图参考图（公网可访问 URL，服务端负责下载转传） */
  refImageUrl?: string
  /** seedream-app：1–3 张参考图，角色图排首位 */
  imageUrls?: string[]
  /** seedream-app：输出宽高；缺省按 aspectRatio 换算 */
  width?: number
  height?: number
  aspectRatio: string
  /** qwen-edit：百万像素档位（默认 "3"） */
  megapixels?: string
  /** qwen-edit：参考分辨率（默认 1472） */
  refResolution?: string
  /** qwen-edit：3 个 LoRA 槽（名称+强度），缺省走应用默认时由调用方决定 */
  loras?: RhgLoraSlot[]
  /** qwen-edit：应用档位 fast=高速档（缺省，原应用）/ quality=质量档（新应用）；krea2 忽略 */
  qwenMode?: QwenAppMode
}

export type RhgPhotoSubmitOutput = { taskId: string }

/** 提交一张海外消费级 AI 应用出图任务，返回任务号供轮询 */
export async function submitRhgPhoto(
  input: RhgPhotoSubmitInput,
): Promise<RhgPhotoSubmitOutput> {
  const webappId =
    input.engine === "qwen-edit"
      ? input.qwenMode === "quality"
        ? RHG_AI_APP.qwenImageEditQuality
        : RHG_AI_APP.qwenImageEdit
      : input.engine === "seedream-app"
        ? RHG_AI_APP.seedreamV5ProImageEdit
        : RHG_AI_APP.krea2TextToImage
  const nodes = await getAppNodesCached(input.csmKey, webappId)

  let overrides: Array<{ nodeId: string; fieldName: string; fieldValue: unknown }>
  if (input.engine === "qwen-edit") {
    if (!input.refImageUrl) throw new RhGlobalError("ref_required", "改图应用需要一张参考图")
    // 实测该应用图片节点直接吃公网可访问 URL（无需先走上传接口——消费级 Key
    // 打 /task/openapi/upload 会被拒），参考图已是公读永久链，直接填进图片节点
    overrides = buildQwenEditNodeValues(nodes, {
      prompt: input.prompt,
      imageFileName: input.refImageUrl,
      aspectRatio: input.aspectRatio,
      megapixels: input.megapixels || QWEN_EDIT_DEFAULTS.megapixels,
      refResolution: input.refResolution || QWEN_EDIT_DEFAULTS.refResolution,
      loras: input.loras ?? QWEN_DEFAULT_LORAS,
    })
    // 检查应用里的图片节点已被覆写命中（按节点类型而非字段名猜）：
    // 应用至少要有一个 IMAGE 节点，且覆写列表命中其中一个
    const imageNodeCovered = (
      list: RhgAppNode[],
      vals: typeof overrides,
    ): boolean => {
      const imageNodes = list.filter((n) => n.fieldType === "IMAGE")
      if (!imageNodes.length) return false
      return imageNodes.some((n) =>
        vals.some((v) => v.nodeId === n.nodeId && v.fieldName === n.fieldName),
      )
    }
    if (!imageNodeCovered(nodes, overrides)) {
      // 节点匹配没找到图片槽：缓存可能过期，强刷一次节点再匹配
      appNodesCache.delete(webappId)
      const fresh = await getAppNodesCached(input.csmKey, webappId)
      nodes.length = 0
      nodes.push(...fresh)
      overrides = buildQwenEditNodeValues(nodes, {
        prompt: input.prompt,
        imageFileName: input.refImageUrl,
        aspectRatio: input.aspectRatio,
        megapixels: input.megapixels || QWEN_EDIT_DEFAULTS.megapixels,
        refResolution: input.refResolution || QWEN_EDIT_DEFAULTS.refResolution,
        loras: input.loras ?? QWEN_DEFAULT_LORAS,
      })
      if (!imageNodeCovered(nodes, overrides)) {
        throw new RhGlobalError(
          "image_node_missing",
          "应用里没找到图片上传节点，改图跑不起来，先在 RunningHub 网页上确认这个应用能正常用图生图",
        )
      }
    }
  } else if (input.engine === "seedream-app") {
    const images = (input.imageUrls?.length
      ? input.imageUrls
      : [input.refImageUrl || ""]
    ).filter(Boolean)
    if (!images.length) throw new RhGlobalError("ref_required", "Seedream 积分版需要至少一张参考图")
    const dims = seedreamDimensions(input.aspectRatio)
    overrides = buildSeedreamEditNodeValues(nodes, {
      prompt: input.prompt,
      imageUrls: images,
      width: input.width || dims.width,
      height: input.height || dims.height,
    })
  } else {
    overrides = buildKreaTextNodeValues(nodes, {
      prompt: input.prompt,
      aspectRatio: input.aspectRatio,
    })
  }
  if (!overrides.length) {
    throw new RhGlobalError("app_nodes_unmatched", "应用参数节点一个都没匹配上，暂时调不动这个应用")
  }
  // 实测只传「被改动的节点」即可（应用其余节点走自身默认；带全量节点反而会因
  // 可选图片槽的 "None" 等默认值导致工作流报 webapp 错误）
  const res = await runRhgApp(input.csmKey, webappId, overrides)
  const taskId = res.taskId != null ? String(res.taskId) : ""
  if (!taskId) throw new RhGlobalError("no_task_id", "应用已接收但没返回任务号")
  return { taskId }
}

export type RhgWan22VideoInput = {
  csmKey: string
  prompt: string
  refImageUrl: string
  duration: string
}

/** 万相 2.2 海外积分版：单图 + 提示词 + 时长，消费级 Key 扣积分。
 * 画幅跟随参考图；应用没有分辨率、音频参考等输入，不在前端伪造这些参数。 */
export async function submitRhgWan22Video(
  input: RhgWan22VideoInput,
): Promise<RhgPhotoSubmitOutput> {
  const webappId = RHG_AI_APP.wan22ImageToVideo
  const nodes = await getAppNodesCached(input.csmKey, webappId)
  const imageNode = nodes.find((n) => n.fieldType === "IMAGE")
  const promptNode = nodes.find(
    (n) => isStringNode(n) && /^(text|prompt)$/i.test(n.fieldName),
  )
  const durationNode = nodes.find(
    (n) => (n.fieldType === "INT" || n.fieldType === "FLOAT") && n.fieldName === "value",
  )
  if (!imageNode || !promptNode) {
    throw new RhGlobalError("app_nodes_unmatched", "万相积分版的图片或提示词输入未匹配上")
  }
  const parsedDuration = Number(input.duration)
  const duration = Number.isFinite(parsedDuration)
    ? String(Math.max(2, Math.min(15, Math.round(parsedDuration))))
    : "5"
  const overrides: Array<{ nodeId: string; fieldName: string; fieldValue: unknown }> = [
    { nodeId: imageNode.nodeId, fieldName: imageNode.fieldName, fieldValue: input.refImageUrl },
    { nodeId: promptNode.nodeId, fieldName: promptNode.fieldName, fieldValue: input.prompt },
  ]
  if (durationNode) {
    overrides.push({
      nodeId: durationNode.nodeId,
      fieldName: durationNode.fieldName,
      fieldValue: durationNode.fieldType === "INT" ? Number(duration) : duration,
    })
  }
  const res = await runRhgApp(input.csmKey, webappId, overrides)
  const taskId = res.taskId != null ? String(res.taskId) : ""
  if (!taskId) throw new RhGlobalError("no_task_id", "万相积分版提交后没拿到任务号")
  return { taskId }
}

export type RhgWanVideoInput = {
  entKey: string
  prompt: string
  /** 角色参考图（公网 URL，排 imageUrls 首位；reference-to-video 直吃外链） */
  refImageUrl: string
  /** 其余参考图（用户本轮上传的场景/动作图，公网 URL，依次跟在角色图后） */
  extraImageUrls?: string[]
  /** 角色卡绑定的音色参考音频（公网 URL；给了就进 audioUrls，提示词自动附加音色参考文本） */
  audioRefUrl?: string
  resolution: string
  duration: string
  aspectRatio: string
}

/** 外链直传被海外端拒收时，错误文案里常出现的关键词（积分不足等不属此类，不退回） */
const RHG_BAD_URL_HINT = /url|link|download|fetch|图片|链接|地址|invalid|not\s*access|无法访问/i

/**
 * 提交万相 3.0 视频（企业级标准模型，用户自有 Key、按预检币种扣美元余额或积分），返回任务号。
 *
 * 主走官方「参考生视频」reference-to-video：imageUrls 直接放公网图片地址
 * （角色图在首位、用户参考图跟后），免掉一次上传换链，角色长相一致性也更好。
 * 仅当海外端明确抱怨外链不可用时，才退回「首帧图生视频」：先把角色图上传换
 * 内部 download_url，再发 firstFrameUrl。
 */
export async function submitRhgWan30Video(
  input: RhgWanVideoInput,
): Promise<RhgPhotoSubmitOutput> {
  const imageUrls = [
    input.refImageUrl,
    ...(input.extraImageUrls || []),
  ]
    .map((u) => String(u || "").trim())
    .filter(Boolean)
    .slice(0, 9)
  // 角色卡绑了音色样本就作音频参考（audioUrls），并在提示词末尾附加固定文本
  // 「女生音色参考音频1」，让模型把音频1当成女性角色的音色参考来演绎对白
  const audioUrls = [String(input.audioRefUrl || "").trim()].filter(Boolean).slice(0, 1)
  const mainPrompt = audioUrls.length
    ? `${input.prompt}\n女生音色参考音频1`
    : input.prompt

  // ── 主通道：参考生视频，字段按官方 apiCallDemo 文档原样给齐 ──
  try {
    const res = await runRhgStandard(
      input.entKey,
      RHG_STANDARD_ENDPOINT.wan30ReferenceToVideo,
      {
        prompt: mainPrompt,
        videoUrls: [],
        imageUrls,
        audioUrls,
        fileUrl: null,
        linkUrl: null,
        resolution: input.resolution,
        aspectRatio: input.aspectRatio,
        duration: input.duration,
        audio: true,
        enableThinking: false,
        seed: null,
        promptExtend: true,
        watermark: false,
      },
    )
    const taskId = res.taskId != null ? String(res.taskId) : ""
    if (taskId) return { taskId }
    // 200 但没任务号又没抛错（理论上后端会拦 errorCode）：交给兜底
    throw new RhGlobalError("no_task_id", "参考生视频没返回任务号")
  } catch (err) {
    const msg = err instanceof RhGlobalError ? err.message : String(err)
    // 只有「图片地址不可用」类错误才退回上传通道；积分不足/参数非法/审核等直接抛
    if (!RHG_BAD_URL_HINT.test(msg)) throw err
  }

  // ── 兜底通道：首帧图生视频（先上传角色图换内部 download_url） ──
  const up = await uploadRhgStandardImage(input.entKey, input.refImageUrl)
  const res = await runRhgStandard(
    input.entKey,
    RHG_STANDARD_ENDPOINT.wan30ImageToVideo,
    {
      prompt: input.prompt,
      firstFrameUrl: up.url,
      resolution: input.resolution,
      aspectRatio: input.aspectRatio,
      duration: input.duration,
    },
  )
  const taskId = res.taskId != null ? String(res.taskId) : ""
  if (!taskId) throw new RhGlobalError("no_task_id", "视频任务提交后没拿到任务号")
  return { taskId }
}

/** 出图引擎：dola=平台内置 Seedream；seedream-app=海外 Seedream 积分版；
 * qwen-edit=海外 Qwen 改图应用；krea2=海外 Krea2 文生图 */
export type PhotoEngineId = "dola" | "seedream-app" | "qwen-edit" | "krea2"

/** 豆包 Seedream 5.5 图生图在海外站的标准端点（与国内站同路径）；扣账号积分 */
export const RHG_SEEDREAM_I2I_ENDPOINT = "dola-Seedream-5.5/image-to-image"

/** 走企业级标准模型通道提交一张图生图（Seedream 同款，用户自有 Key、按预检币种扣美元余额或积分）。
 *  字段与平台内置图生图保持一致：给了 width/height 就按宽高定画幅（不传 resolution），
 *  否则按 resolution 档位出图（如改图用 "1K"） */
export type RhgStandardImageInput = {
  entKey: string
  prompt: string
  imageUrls: string[]
  width?: number
  height?: number
  resolution?: string
}

export async function submitRhgStandardImage(
  input: RhgStandardImageInput,
): Promise<RhgPhotoSubmitOutput> {
  const res = await runRhgStandard(input.entKey, RHG_SEEDREAM_I2I_ENDPOINT, {
    prompt: input.prompt,
    imageUrls: input.imageUrls,
    ...(input.width ? { width: input.width } : {}),
    ...(input.height ? { height: input.height } : {}),
    // 5.5 的清晰度枚举只有 1K/1.5K/2K、没有 empty：不传该字段时让宽高决定画幅
    ...(input.resolution ? { resolution: input.resolution } : {}),
    outputFormat: "jpeg",
  })
  const taskId = res.taskId != null ? String(res.taskId) : ""
  if (!taskId) throw new RhGlobalError("no_task_id", "出图任务提交后没拿到任务号")
  return { taskId }
}

/** 走企业级标准模型通道提交一条多模态视频（Seedance 国际版同款，用户自有 Key、按预检币种扣美元余额或积分）。
 *  endpoint 由调用方按所选模型给（国内/海外同路径）；声音与真人模式固定开启 */
export type RhgStandardVideoInput = {
  entKey: string
  endpoint: string
  prompt: string
  imageUrls: string[]
  audioUrls?: string[]
  resolution: string
  duration: string
  ratio: string
}

export async function submitRhgStandardVideo(
  input: RhgStandardVideoInput,
): Promise<RhgPhotoSubmitOutput> {
  const res = await runRhgStandard(input.entKey, input.endpoint, {
    prompt: input.prompt,
    imageUrls: input.imageUrls,
    ...(input.audioUrls && input.audioUrls.length ? { audioUrls: input.audioUrls } : {}),
    resolution: input.resolution,
    duration: input.duration,
    ratio: input.ratio,
    generateAudio: true,
    realPersonMode: true,
  })
  const taskId = res.taskId != null ? String(res.taskId) : ""
  if (!taskId) throw new RhGlobalError("no_task_id", "视频任务提交后没拿到任务号")
  return { taskId }
}

export const PHOTO_ENGINE_OPTIONS: {
  id: PhotoEngineId
  label: string
  hint: string
  /** 国内路线（平台通道）是否可用。Qwen 改图 / Krea2 文生图是海外站的 AI 应用，
   *  国内站没有对应通道，选国内时这两项置灰 */
  cn: boolean
  /** 海外路线是否可用。四个引擎海外都能用：dola 走企业级标准端点（带计费标识扣积分），
   *  其余三个走消费级 AI 应用（扣积分） */
  global: boolean
}[] = [
  {
    id: "dola",
    label: "Seedream 5.5（标准版）",
    cn: true,
    global: true,
    hint: "图生图。国内走平台通道扣本站积分；海外带平台计费标识调同款端点，扣海外积分",
  },
  {
    id: "seedream-app",
    label: "Seedream 5 Pro（积分版）",
    cn: false,
    global: true,
    hint: "海外官方多图编辑应用，走消费级 Key 扣海外积分",
  },
  {
    id: "qwen-edit",
    label: "Qwen Image 改图",
    cn: false,
    global: true,
    hint: "海外站 AI 应用，参考图＋提示词，走消费级会员 Key 扣海外积分",
  },
  {
    id: "krea2",
    label: "Krea2 文生图",
    cn: false,
    global: true,
    hint: "海外站 AI 应用，只用提示词，走消费级会员 Key 扣海外积分",
  },
]

export function isPhotoEngineId(v: unknown): v is PhotoEngineId {
  return v === "dola" || v === "seedream-app" || v === "qwen-edit" || v === "krea2"
}

/** 图片模型缺省：豆包 Seedream 标准版（唯一国内可用的引擎） */
export const PHOTO_MODEL_DEFAULT: PhotoEngineId = "dola"

/** 按当前路线校验图片模型：与视频侧 pickVideoModel 同构。不在清单里、或该路线下
 *  不可用（国内选 Qwen / Krea2 等海外应用）一律回落默认。切换路线后老选择自动纠正，
 *  不需要额外数据迁移 */
export function pickPhotoModel(
  saved: unknown,
  route: "platform" | "overseas",
): PhotoEngineId {
  const id = typeof saved === "string" ? saved : ""
  const hit = PHOTO_ENGINE_OPTIONS.find((m) => m.id === id)
  if (!hit) return PHOTO_MODEL_DEFAULT
  return route === "overseas"
    ? hit.global
      ? hit.id
      : PHOTO_MODEL_DEFAULT
    : hit.cn
      ? hit.id
      : PHOTO_MODEL_DEFAULT
}
