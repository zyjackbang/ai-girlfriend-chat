/**
 * /video 返视频功能的共享配置（模型清单、参数选项、缺省值、参数归一化）。
 * 拆成独立叶子模块：useHome 与 SettingsDialog 都从这里取，避免组件运行时
 * import 巨型 hook 模块造成的依赖环 / 静态解析困扰。
 */

/** 统一的「国内 / 海外」路线开关取值（图片与视频共用这一个开关，不再各设一个）：
 *  - platform＝国内路线：走 runninghub.cn 平台通道，扣登录账号在本站的积分
 *  - overseas＝海外路线：走 runninghub.ai，用用户自己填的企业级共享 Key，
 *    标准模型按账号计费版本与预检币种扣美元余额或积分
 * 海外路线下 Qwen 改图 / Krea2 文生图另用同一账号的消费级会员 Key（AI 应用通道），
 * 这类应用扣海外积分；两把 Key 的分工与实测依据见 lib/rhGlobal.ts 文件头。 */
export type VideoRoute = "platform" | "overseas"
/** 统一路线开关的别名：语义上它管的是整个海外/国内 API 归属，不只是视频 */
export type ApiRoute = VideoRoute
export const API_ROUTE_DEFAULT: ApiRoute = "platform"

export function isApiRoute(v: unknown): v is ApiRoute {
  return v === "platform" || v === "overseas"
}

/** 从存下来的偏好（本机 localStorage 或云端快照）里解析路线。
 *  优先读新的统一字段 apiRoute；老数据只有 videoRoute / seedreamRoute 两个分开关，
 *  任一为 "overseas" 就按海外处理——这样升级后老用户的路线选择不会莫名跳回国内 */
export function resolveSavedApiRoute(saved: {
  apiRoute?: unknown
  videoRoute?: unknown
  seedreamRoute?: unknown
} | null | undefined): ApiRoute {
  if (!saved) return API_ROUTE_DEFAULT
  if (isApiRoute(saved.apiRoute)) return saved.apiRoute
  return saved.videoRoute === "overseas" || saved.seedreamRoute === "overseas"
    ? "overseas"
    : API_ROUTE_DEFAULT
}

/** 万相 3.0 参考生视频——国内平台通道的模型 slug（CN 站目录名，路由已装）。
 *  实测 480P·5 秒 ¥1.05，比同规格 Seedance 2.0 Fast（¥2.50）便宜一半多，故列为首选默认。
 *  海外路线下同一模型走标准端点 alibaba/wan-3.0/reference-to-video（企业级 Key）。 */
export const WAN30_VIDEO_MODEL = "wan-3-0-reference-to-video"

/** 已废弃的老 slug：万相 3.0 曾经只能走海外企业级通道时用这个名字存进了用户设置与历史任务。
 *  现在两条路线都用 WAN30_VIDEO_MODEL，但老数据里可能还留着它，需要识别并迁移。 */
export const RHG_WAN30_VIDEO_MODEL = "rhg-wan30-image-to-video"

/** 万相 2.2 海外积分版：走消费级 AI 应用，不走企业级标准模型。
 * 没有美元余额时可选；画幅跟随参考图，只暴露应用真实支持的时长输入。 */
export const RHG_WAN22_POINTS_VIDEO_MODEL = "rhg-wan22-image-to-video-points"

/** 是否万相 3.0（新旧 slug 都认）。万相的参数字段名与 Seedance 不同
 *  （aspectRatio 而非 ratio、resolution 大写 480P、时长支持 auto 与 2–30），提交前要分叉 */
export function isWan30Model(model: string): boolean {
  return model === WAN30_VIDEO_MODEL || model === RHG_WAN30_VIDEO_MODEL
}
export function isWan22PointsModel(model: string): boolean {
  return model === RHG_WAN22_POINTS_VIDEO_MODEL
}

/** @deprecated 改用 isWan30Model（同义，保留只为老调用点与历史数据判定不出错） */
export function isRhgWan30Model(model: string): boolean {
  return isWan30Model(model)
}

export const VIDEO_RETURN_MODELS: {
  id: string
  label: string
  /** 国内路线（平台通道）是否可用 */
  cn: boolean
  /** 海外路线（企业级 Key 调标准端点）是否可用 */
  global: boolean
  /** 选择按钮下的一句补充说明（费用/能力差异） */
  hint: string
  /** 当前路线下不可选时，按钮上给的短句原因 */
  unavailableHint?: string
}[] = [
  {
    id: WAN30_VIDEO_MODEL,
    label: "万相 3.0（推荐）",
    cn: true,
    global: true,
    hint: "首选默认。人物动作与镜头最自然，480P·5 秒约 ¥1.05，两条路线都能用",
  },
  {
    id: RHG_WAN22_POINTS_VIDEO_MODEL,
    label: "万相 2.2（海外积分版）",
    cn: false,
    global: true,
    hint: "没有美元余额也能用：消费级 Key 扣海外积分，画幅跟随参考图，清晰度由应用决定",
    unavailableHint: "这是海外消费级应用，切到海外路线并填消费级 Key 才能用",
  },
  {
    id: "seedance-2-5-flash-global-multimodal-video-token",
    label: "Seedance 2.5 Flash",
    cn: false,
    global: true,
    hint: "最新快速档，出片快、支持长时长",
    unavailableHint: "国内站还没上这个端点，切到海外路线才能用",
  },
  {
    id: "seedance-2-0-global-fast-multimodal-video",
    label: "Seedance 2.0 Fast",
    cn: true,
    global: true,
    hint: "Seedance 里最快最省的一档，480P·5 秒约 ¥2.50",
  },
  {
    id: "seedance-2-0-global-multimodal-video",
    label: "Seedance 2.0 Standard",
    cn: true,
    global: true,
    hint: "更稳更细腻，约 ¥0.6 起",
  },
  {
    id: "seedance-2-5-global-multimodal-video-token",
    label: "Seedance 2.5",
    cn: true,
    global: true,
    hint: "支持更长时长（最多 30 秒），约 ¥1.0 起",
  },
]
export const VIDEO_MODEL_IDS = new Set(VIDEO_RETURN_MODELS.map((m) => m.id))

/** 各视频模型在 RH OpenAPI 上的标准端点路径。海外路线按这份表透传端点；
 *  国内路线由后端按 slug 自行映射，这份表同时供排查与对照上游接口名。
 *  加端点时后端 rh_global.pb.js 的 ALLOW 白名单也要同步加，否则回 endpoint_not_allowed */
export const VIDEO_MODEL_ENDPOINT: Record<string, string> = {
  [WAN30_VIDEO_MODEL]: "alibaba/wan-3.0/reference-to-video",
  "seedance-2-5-flash-global-multimodal-video-token":
    "bytedance/seedance-2.5-flash-token/multimodal-video",
  "seedance-2-0-global-fast-multimodal-video":
    "bytedance/seedance-2.0-global-fast/multimodal-video",
  "seedance-2-0-global-multimodal-video":
    "bytedance/seedance-2.0-global/multimodal-video",
  "seedance-2-5-global-multimodal-video-token":
    "bytedance/seedance-2.5-global-token/multimodal-video",
}

/** 国内路线（平台通道）可选的视频模型 */
export const PLATFORM_VIDEO_MODELS = VIDEO_RETURN_MODELS.filter((m) => m.cn)
/** 海外路线（企业级 Key）可选的视频模型 */
export const OVERSEAS_VIDEO_MODELS = VIDEO_RETURN_MODELS.filter((m) => m.global)

/** 缺省视频参数：万相 3.0、480p 竖版 9:16、5 秒，带声音 */
export const DEFAULT_VIDEO_MODEL = WAN30_VIDEO_MODEL
export const DEFAULT_VIDEO_RATIO = "9:16"
export const DEFAULT_VIDEO_DURATION = "5"
/** Seedance 系列用小写枚举（480p），万相用大写（480P）——提交前按模型转换 */
export const DEFAULT_VIDEO_RESOLUTION = "480p"

/** 画幅选项：Seedance 2.5 Token 版只支持 adaptive，其余通用；提交时按模型兜底 */
export const VIDEO_RATIO_OPTIONS: { id: string; label: string }[] = [
  { id: "9:16", label: "9:16 竖版（手机全屏）" },
  { id: "3:4", label: "3:4 竖版" },
  { id: "1:1", label: "1:1 方形" },
  { id: "4:3", label: "4:3 横版" },
  { id: "16:9", label: "16:9 横版（宽屏）" },
  { id: "adaptive", label: "跟随首帧图（自适应）" },
]
/** 时长选项（秒）：2.5 与万相可到 30 秒，2.0 版上限 15 秒，提交时按模型夹取 */
export const VIDEO_DURATION_OPTIONS: { id: string; label: string }[] = [
  { id: "5", label: "5 秒（最省，推荐）" },
  { id: "8", label: "8 秒" },
  { id: "10", label: "10 秒" },
  { id: "15", label: "15 秒（费用最高）" },
]
/** 分辨率选项（Seedance 口径，小写）；万相提交时由 toWanResolution 转成大写 */
export const VIDEO_RESOLUTION_OPTIONS: { id: string; label: string }[] = [
  { id: "480p", label: "480p（最快最省，推荐）" },
  { id: "720p", label: "720p（清晰）" },
  { id: "1080p", label: "1080p（高清，费用更高）" },
]

/** 按当前路线校验视频模型：不在清单里、或该路线下不可用（如国内选 Seedance 2.5 Flash）
 *  一律回落到默认万相 3.0。切换开关后老选择自动纠正，不需要额外的数据迁移 */
export function pickVideoModel(saved: unknown, route: ApiRoute): string {
  const id = typeof saved === "string" ? saved : ""
  const hit = VIDEO_RETURN_MODELS.find((m) => m.id === id || (isWan30Model(id) && isWan30Model(m.id)))
  if (!hit) return DEFAULT_VIDEO_MODEL
  return route === "overseas" ? (hit.global ? hit.id : DEFAULT_VIDEO_MODEL) : hit.cn ? hit.id : DEFAULT_VIDEO_MODEL
}

/** Seedance 系列的分辨率枚举是小写（480p），万相是大写（480P） */
export function toWanResolution(resolution: string): string {
  const r = String(resolution || "").trim().toLowerCase()
  return r === "1080p" ? "1080P" : r === "720p" ? "720P" : "480P"
}

/** 把用户设置的视频参数按所选模型归一化：模型只认它支持的枚举，越界一律夹回安全值。
 *  - 万相 3.0：resolution 转大写、画幅保留用户选择（含 adaptive）、时长支持 auto 与 2–30
 *  - Seedance：2.5 Token 版画幅仅 adaptive；2.0 版时长上限 15、2.5 版上限 30，"-1"=自动
 *  返回字段名统一用 ratio/resolution，由提交处按模型改成 aspectRatio（万相）或 ratio（Seedance） */
export function resolveVideoParams(
  model: string,
  ratio?: string,
  duration?: string,
  resolution?: string,
): { ratio: string; duration: string; resolution: string } {
  const r =
    ratio && VIDEO_RATIO_OPTIONS.some((o) => o.id === ratio)
      ? ratio
      : DEFAULT_VIDEO_RATIO
  const res =
    resolution && VIDEO_RESOLUTION_OPTIONS.some((o) => o.id === resolution)
      ? resolution
      : DEFAULT_VIDEO_RESOLUTION

  if (isWan30Model(model)) {
    // 万相：时长枚举 auto / 2–30，画幅全支持（含 adaptive）
    const d = String(duration || "").trim()
    let outDuration = DEFAULT_VIDEO_DURATION
    if (d === "auto" || d === "-1") outDuration = "auto"
    else if (/^\d{1,2}$/.test(d)) outDuration = String(Math.max(2, Math.min(30, Number(d))))
    return { ratio: r, duration: outDuration, resolution: toWanResolution(res) }
  }

  const is25 =
    model === "seedance-2-5-global-multimodal-video-token" ||
    model === "seedance-2-5-flash-global-multimodal-video-token"
  const d = duration && /^(-1|\d{1,2})$/.test(duration) ? duration : DEFAULT_VIDEO_DURATION
  // 2.5 Token 版只吃 adaptive；其余模型保留用户选择
  const outRatio = is25 ? "adaptive" : r
  // 时长夹取："-1" 自动放行；否则按模型上限夹
  let outDuration = d
  if (d !== "-1") {
    const cap = is25 ? 30 : 15
    const n = Math.max(4, Math.min(cap, Number(d) || 5))
    outDuration = String(n)
  }
  return { ratio: outRatio, duration: outDuration, resolution: res }
}
