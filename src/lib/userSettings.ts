import { getPocketBaseUrl, pb } from "@/lib/pb"
import {
  decodeRhToken,
  getRhAccessToken,
  vibexAuthHeaders,
} from "@/lib/rhLogin"
import { toPermanentRhUrl } from "@/lib/photoPersist"
import {
  defaultRefImageForSlot,
  isPresetRefImage,
  PRESET_LIST_VERSION,
  PRESET_REF_IMAGES,
  type GirlfriendPersona,
  type UserIdentity,
} from "@/lib/personas"

const USER_PREFS_LOCAL_KEY = "h3-user-prefs-v1"

/** 默认模型迁移标记版本：本次把默认模型统一切到 DeepSeek V4 Flash */
export const DEFAULT_MODEL_MIGRATION_V = 1
const DEFAULT_MODEL_AFTER_MIGRATION = "deepseek-v4-flash"

/** 旧款豆包 2.0 Lite 端点已关闭（InvalidEndpoint.ClosedEndpoint）：
 *  选它做返图提示词总结的存量偏好统一迁到新款 2.1 Lite */
const PHOTO_PROMPT_CLOSED_MODEL = "doubao-seed-2.0-lite"
const PHOTO_PROMPT_MODEL_AFTER_CLOSED = "doubao-seed-2.1-lite"

/**
 * 默认模型一次性迁移：老偏好（本地或云端）里记着旧模型时，统一切到新默认。
 * 迁移标记会跟着偏好一起保存/上云；迁移后用户再手动换模型不受影响。
 * 顺带把已关停端点的提示词总结模型迁到新款（无迁移标记，读到旧值就迁）。
 */
export function migrateDefaultModel(prefs: UserPrefs): UserPrefs {
  let next = prefs
  if (prefs.defaultModelMigrationV !== DEFAULT_MODEL_MIGRATION_V) {
    next = {
      ...next,
      defaultModel: DEFAULT_MODEL_AFTER_MIGRATION,
      defaultModelMigrationV: DEFAULT_MODEL_MIGRATION_V,
    }
  }
  if (next.photoPromptModel === PHOTO_PROMPT_CLOSED_MODEL) {
    next = { ...next, photoPromptModel: PHOTO_PROMPT_MODEL_AFTER_CLOSED }
  }
  return next
}

/** 本地偏好快照（Home 与角色管理页共用同一份 localStorage 单一来源） */
export function loadLocalPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(USER_PREFS_LOCAL_KEY)
    if (!raw) return {}
    const data = JSON.parse(raw) as UserPrefs
    if (!data || typeof data !== "object") return {}
    const migrated = migrateDefaultModel(data)
    if (migrated !== data) {
      localStorage.setItem(USER_PREFS_LOCAL_KEY, JSON.stringify(migrated))
    }
    return migrated
  } catch {
    return {}
  }
}

export function saveLocalPrefs(prefs: UserPrefs) {
  try {
    localStorage.setItem(USER_PREFS_LOCAL_KEY, JSON.stringify(prefs))
  } catch {
    /* ignore */
  }
}

/** 返图参考图槽位（全聊天通用一份，随账号设置云同步）。
 *  四个槽位各有一张系统内置默认图：所有用户可随意切换生效槽位；
 *  上传自己的照片覆盖该槽位（url !== 默认图），清空后 url 恢复默认图。 */
export type RefImageSlot = {
  id: string
  name: string
  url?: string
  /** 该槽位图片的定妆描述缓存（外貌发型五官 + 参考服装） */
  look?: string
  /** 定妆缓存对应的参考图 URL（与 url 不一致 = 缓存过期） */
  lookOf?: string
  /** 定妆缓存版本（= REF_LOOK_CACHE_VER 才有效；旧串图时代缓存读入即作废） */
  lookVer?: number
  /** 这份定妆描述是哪个提示词模型反推的；与当前所选模型不一致则重新反推 */
  lookModel?: string
}

/** 定妆反推缓存版本：v4 起反推固定由视觉已验证的模型执行 */
export const REF_LOOK_CACHE_VER = 4
/** 全局参考图槽位数：四个槽位各配一张系统内置默认图 */
export const GLOBAL_REF_SLOT_MAX = 4

/** 旧版自动起的栏位名（迁移时若是内置默认图则换成预设图标签） */
const LEGACY_REF_AUTO_NAME = /^(内置参考图|参考图 \d+|预设参考图)$/

/** 全局参考图槽位清洗：四槽各配内置默认图（空槽自动补默认图）、
 *  定妆缓存只在「缓存图 = 当前图」时保留（换图/恢复默认自动作废重析）、
 *  旧版 5 槽数据的第 5 槽自定义图迁移到仍挂着默认图的槽位（不丢用户上传） */
export function sanitizeGlobalRefSlots(raw: unknown): RefImageSlot[] {
  const list = Array.isArray(raw) ? raw : []
  const parsed = (list as unknown[])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .slice(0, 8)
    .map((x, i) => {
      const url =
        typeof x.url === "string" && /^(https?:\/\/|\/)/.test(x.url.trim())
          ? toPermanentRhUrl(x.url.trim())
          : undefined
      const lookOk =
        x.lookVer === REF_LOOK_CACHE_VER &&
        typeof x.lookOf === "string" &&
        !!x.lookOf.trim() &&
        toPermanentRhUrl(x.lookOf.trim()) === url
      return {
        id: typeof x.id === "string" && x.id ? x.id : `grs-${i}`,
        name:
          typeof x.name === "string" && x.name.trim()
            ? x.name.trim().slice(0, 12)
            : "",
        url,
        look:
          lookOk && typeof x.look === "string" && x.look.trim()
            ? x.look.trim().slice(0, 320)
            : undefined,
        lookOf: lookOk ? url : undefined,
        lookVer: lookOk ? REF_LOOK_CACHE_VER : undefined,
        // 定妆缓存按模型区分：换了提示词模型后旧缓存作废
        lookModel:
          lookOk && typeof x.lookModel === "string" && x.lookModel.trim()
            ? x.lookModel.trim().slice(0, 64)
            : undefined,
      }
    })
  const slots: RefImageSlot[] = []
  for (let i = 0; i < GLOBAL_REF_SLOT_MAX; i += 1) {
    const p = parsed[i]
    const def = defaultRefImageForSlot(i)
    const url = p?.url || def
    const isDefault = url === def
    slots.push({
      id: p?.id || `grs-${i}`,
      name:
        p?.name && !(isDefault && LEGACY_REF_AUTO_NAME.test(p.name))
          ? p.name
          : isDefault
            ? PRESET_REF_IMAGES[i]?.label || `内置参考图 ${i + 1}`
            : `参考图 ${i + 1}`,
      url,
      look: p?.lookOf === url ? p.look : undefined,
      lookOf: p?.lookOf === url ? url : undefined,
      lookVer: p?.lookOf === url ? REF_LOOK_CACHE_VER : undefined,
      lookModel: p?.lookOf === url ? p.lookModel : undefined,
    })
  }
  // 旧版 5 槽上限时代的「第 5 槽自定义图」：迁到还在用内置默认图的槽位
  for (let j = GLOBAL_REF_SLOT_MAX; j < parsed.length; j += 1) {
    const p = parsed[j]
    if (!p?.url || isPresetRefImage(p.url)) continue
    const target = slots.findIndex((s, i) => s.url === defaultRefImageForSlot(i))
    if (target < 0) break
    slots[target] = {
      id: p.id,
      name: p.name || `参考图 ${target + 1}`,
      url: p.url,
      look: p.look,
      lookOf: p.lookOf,
      lookVer: p.lookVer,
    }
  }
  return slots
}

/** 用户上传的克隆音色条目（音色库：可命名 / 切换 / 删除，跟随账号云同步） */
export type ClonedVoice = {  voiceId: string
  name: string
  /** 克隆时绑定的朗读引擎（克隆音色与引擎绑定，混用会失败） */
  engine?: "speech-02-turbo" | "speech-2.8-turbo"
  /** 克隆时上传的样本音频地址：豆包引擎朗读时作参考音频模仿这个音色；
   *  旧克隆音色没有存样本，豆包只能用默认声音（重新克隆一次即可补上） */
  sampleUrl?: string
  createdAt: number
}

/** 音色库清洗：过滤坏条目、去重、上限 20 个 */
export function sanitizeClonedVoices(raw: unknown): ClonedVoice[] {
  if (!Array.isArray(raw)) return []
  const out: ClonedVoice[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const v = item as Record<string, unknown>
    if (typeof v.voiceId !== "string" || !v.voiceId) continue
    if (seen.has(v.voiceId)) continue
    seen.add(v.voiceId)
    out.push({
      voiceId: v.voiceId,
      name:
        typeof v.name === "string" && v.name.trim()
          ? v.name.trim().slice(0, 24)
          : "我的音色",
      engine: v.engine === "speech-02-turbo" ? "speech-02-turbo" : "speech-2.8-turbo",
      sampleUrl:
        typeof v.sampleUrl === "string" && /^https?:\/\//.test(v.sampleUrl.trim())
          ? v.sampleUrl.trim().slice(0, 500)
          : undefined,
      createdAt:
        typeof v.createdAt === "number" && Number.isFinite(v.createdAt)
          ? v.createdAt
          : Date.now(),
    })
    if (out.length >= 20) break
  }
  return out
}

/** 技能库并集：按 id 去重，同 id 保留 addedAt 较新的一份（后者覆盖前者） */
function mergeSkillLibraryEntries(
  a: unknown,
  b: unknown,
): import("@/lib/skillPack").SkillLibraryEntry[] | null {
  type Entry = import("@/lib/skillPack").SkillLibraryEntry
  const la = Array.isArray(a) ? (a as Entry[]) : []
  const lb = Array.isArray(b) ? (b as Entry[]) : []
  if (!la.length && !lb.length) return null
  const byId = new Map<string, Entry>()
  for (const e of [...la, ...lb]) {
    if (!e || typeof e.id !== "string" || !e.id) continue
    const prev = byId.get(e.id)
    if (!prev || Number(e.addedAt ?? 0) >= Number(prev.addedAt ?? 0))
      byId.set(e.id, e)
  }
  return [...byId.values()]
}

/**
 * 多设备偏好合并：素材类字段做并集，云端不整包吞掉本地——
 * 角色卡按名字去重取 savedAt 较新者；参考图槽位逐槽保留「用户自己的图」；
 * 音色库/技能库按 id 去重（云端记录更新，同 id 云端优先）；
 * 其余标量字段以云端为准。保证任一台设备上传的素材换设备登录后仍在。
 */
export function mergePrefsUnion(local: UserPrefs, remote: UserPrefs): UserPrefs {
  const merged: UserPrefs = { ...local, ...remote }

  // 角色卡库：按名字去重，同名保留 savedAt 较新的版本；
  // 已删除的角色按墓碑名单过滤（删除时间不早于最后保存时间的不复活）
  if (
    Array.isArray(local.girlfriendPersonas) ||
    Array.isArray(remote.girlfriendPersonas)
  ) {
    const tombstones = new Map<string, number>()
    for (const t of [
      ...(local.personaTombstones ?? []),
      ...(remote.personaTombstones ?? []),
    ]) {
      if (!t || typeof t.name !== "string" || !t.name) continue
      const at = Number(t.deletedAt || 0)
      if (at > (tombstones.get(t.name) ?? 0)) tombstones.set(t.name, at)
    }
    const byName = new Map<string, GirlfriendPersona>()
    for (const p of [
      ...(local.girlfriendPersonas ?? []),
      ...(remote.girlfriendPersonas ?? []),
    ]) {
      if (!p || typeof p.name !== "string" || !p.name) continue
      const deletedAt = tombstones.get(p.name)
      if (deletedAt && deletedAt >= Number(p.savedAt || 0)) continue
      const prev = byName.get(p.name)
      if (!prev || Number(p.savedAt ?? 0) >= Number(prev.savedAt ?? 0))
        byName.set(p.name, p)
    }
    merged.girlfriendPersonas = [...byName.values()]
    if (tombstones.size) {
      merged.personaTombstones = [...tombstones.entries()]
        .map(([name, deletedAt]) => ({ name, deletedAt }))
        .sort((a, b) => b.deletedAt - a.deletedAt)
        .slice(0, 50)
    }
  }

  // 参考图槽位：同槽位优先保留有「用户自定义图」的一侧（都有则云端优先），
  // 本地独有的槽位条目不丢
  if (
    Array.isArray(local.globalRefSlots) ||
    Array.isArray(remote.globalRefSlots)
  ) {
    const byId = new Map<string, RefImageSlot>()
    for (const s of [
      ...(local.globalRefSlots ?? []),
      ...(remote.globalRefSlots ?? []),
    ]) {
      if (!s || typeof s.id !== "string" || !s.id) continue
      const prev = byId.get(s.id)
      if (!prev) {
        byId.set(s.id, s)
        continue
      }
      const prevCustom = !!prev.url && !isPresetRefImage(prev.url)
      const curCustom = !!s.url && !isPresetRefImage(s.url)
      if (curCustom || !prevCustom) byId.set(s.id, s)
    }
    merged.globalRefSlots = [...byId.values()]
  }

  // 音色库：按 voiceId 去重（云端优先）
  if (Array.isArray(local.clonedVoices) || Array.isArray(remote.clonedVoices)) {
    const byId = new Map<string, ClonedVoice>()
    for (const v of [
      ...(local.clonedVoices ?? []),
      ...(remote.clonedVoices ?? []),
    ]) {
      if (!v || typeof v.voiceId !== "string" || !v.voiceId) continue
      byId.set(v.voiceId, v)
    }
    merged.clonedVoices = [...byId.values()]
  }

  // 技能库：并集去重
  const chatLib = mergeSkillLibraryEntries(
    local.chatSkillLibrary,
    remote.chatSkillLibrary,
  )
  if (chatLib) merged.chatSkillLibrary = chatLib
  const h3Lib = mergeSkillLibraryEntries(
    local.h3SkillLibrary,
    remote.h3SkillLibrary,
  )
  if (h3Lib) merged.h3SkillLibrary = h3Lib

  // 已删除的内置角色名单：并集（任一台删过就不再冒出来）；
  // 任一侧还是旧版预设名单时记的 → 整份作废，保证新版内置角色（如「小柔seeu」）送达每个人
  if (
    local.presetListV !== PRESET_LIST_VERSION ||
    remote.presetListV !== PRESET_LIST_VERSION
  ) {
    merged.dismissedPresetNames = []
  } else if (
    Array.isArray(local.dismissedPresetNames) ||
    Array.isArray(remote.dismissedPresetNames)
  ) {
    merged.dismissedPresetNames = [
      ...new Set([
        ...(local.dismissedPresetNames ?? []),
        ...(remote.dismissedPresetNames ?? []),
      ]),
    ]
  }
  merged.presetListV = PRESET_LIST_VERSION

  // 自我身份：云端没存过内容而本地有 → 保留本地（头像/称呼不丢）
  const hasContent = (v: UserIdentity | null | undefined) =>
    !!v && Object.values(v).some((x) => x != null && x !== "")
  if (hasContent(local.userIdentity) && !hasContent(remote.userIdentity)) {
    merged.userIdentity = local.userIdentity
  }

  merged.updatedAt = Math.max(
    Number(local.updatedAt || 0),
    Number(remote.updatedAt || 0),
  )
  return merged
}

export type UserPrefs = {
  /** 用户自定义接口备注 / 令牌备注（跟账号走，非 RH 平台 Key） */
  apiInput?: string
  defaultModel?: string
  /** 默认模型一次性迁移标记（不随云合并覆盖，仅本机执行一次） */
  defaultModelMigrationV?: number
  defaultDuration?: string
  defaultLanguage?: "zh" | "en"
  /** 自定义 H3 反推技能正文（中文规则，替换内置 CN 规则） */
  h3SkillZh?: string
  /** 自定义 H3 反推技能正文（英文规则，替换内置 EN 规则） */
  h3SkillEn?: string
  h3SkillNameZh?: string
  h3SkillNameEn?: string
  /** 自定义自由聊天技能正文（替换内置自由聊天 system） */
  chatSkill?: string
  chatSkillName?: string
  /**
   * 完整技能文件夹包（Claude 风格：SKILL.md + references/ + agents/）
   * 优先于上面的纯文本字段
   */
  h3SkillPackZh?: import("@/lib/skillPack").SkillPackage | null
  h3SkillPackEn?: import("@/lib/skillPack").SkillPackage | null
  chatSkillPack?: import("@/lib/skillPack").SkillPackage | null
  /** 技能库：永久保存的用户上传技能包列表 */
  chatSkillLibrary?: import("@/lib/skillPack").SkillLibraryEntry[] | null
  h3SkillLibrary?: import("@/lib/skillPack").SkillLibraryEntry[] | null
  /** 当前启用的技能库条目 id；null/缺省 = 内置技能 */
  activeChatSkillId?: string | null
  activeH3SkillId?: string | null
  /** 已克隆的自定义音色 id（跟随账号，跨设备可用）；空 = 用内置音色 */
  customVoiceId?: string
  customVoiceName?: string
  /** 克隆音色绑定的朗读引擎（克隆音色与引擎绑定）；缺省 = 老数据按 02 处理 */
  customVoiceEngine?: "speech-02-turbo" | "speech-2.8-turbo"
  /** 音色库：每个上传克隆过的音色一条（命名/切换/删除都在这份列表上） */
  clonedVoices?: ClonedVoice[] | null
  /** 全局参考图槽位（全聊天通用，跟随账号云同步）；四个槽位各配一张系统内置默认图，上传覆盖、清空恢复默认 */
  globalRefSlots?: RefImageSlot[] | null
  /** 当前生效的全局参考图槽位序号 */
  globalRefActive?: number | null
  /** 女友角色库（跟随账号云同步）；含 voiceIdentity 语音身份，多 savedAt 时间戳 */
  girlfriendPersonas?: GirlfriendPersona[] | null
  /** 已删除角色的墓碑（name+deletedAt）：多端并集合并时防止旧副本把删掉的角色复活 */
  personaTombstones?: { name: string; deletedAt: number }[] | null
  /** 用户在聊天里的自我身份（称呼/头像/自述），女友回话会参考（跟随账号云同步） */
  userIdentity?: UserIdentity | null
  /** 内置预设角色中用户已从角色库删掉的名字（防止刷新后又冒出来） */
  dismissedPresetNames?: string[] | null
  /** 记录 dismissedPresetNames 时的预设名单版本；旧版本记的名单在读入时整体作废 */
  presetListV?: number
  /** 女友聊天：开启后她会隔一阵主动找话题（跟随账号） */
  girlfriendProactive?: boolean
  /** NSFW 放开开关（跟随账号；默认关）：仅打开后 /image /photo 提示词才使用放开规则 */
  nsfwEnabled?: boolean
  /** AI 自动拍照开关（跟随账号；默认关）：开启后她在回复里提到【图片】会自动拍一张发给你（好感度门槛 + 冷却限频） */
  autoPhoto?: boolean
  /** 视频生成开关（跟随账号；默认关）：开启后才能用 /video 让她拍小视频（费用远高于图片） */
  videoEnabled?: boolean
  /** 自动推理开关（跟随账号；默认关）：她回复完会替用户想好下一步；
   *  模式 choices=给出候选回复点选发送；auto=AI 自动替用户回复推进对话 */
  autoReasonEnabled?: boolean
  autoReasonMode?: "choices" | "auto"
  /** 返图/返视频时把对话整理成画面提示词所用的模型（与整体模型列表同步；
   *  缺省或记录值不在列表中时按 doubao-seed-2.1-lite 处理；旧值 2.0-lite
   *  端点已关停，读入时自动迁移到 2.1-lite） */
  photoPromptModel?: string
  /** RunningHub 海外版「企业级共享 API Key」（apiType=SHARED）——海外路线下标准模型
   *  端点唯一认的 Key：万相 3.0、Seedance 全系视频、豆包 Seedream 图生图都靠它，
   *  按账号计费版本与预检币种扣美元余额或积分。消费级 Key 调这些端点会被拒（1014） */
  rhGlobalEntKey?: string
  /** RunningHub 海外版「消费级会员 Key」（apiType=NORMAL）——海外路线下 AI 应用通道用：
   *  Qwen 改图 / Krea2 文生图，扣同一账号的海外积分 */
  rhGlobalCsmKey?: string
  /** 统一的「国内 / 海外」路线开关，图片与视频共用这一个：
   *  platform＝国内，走 runninghub.cn 平台通道，扣登录账号在本站的积分；
   *  overseas＝海外，走 runninghub.ai；标准模型与 AI 应用分别按自己的扣费池结算 */
  apiRoute?: string
  /** 返图出图引擎：dola=平台内置 Seedream（默认）；qwen-edit=海外 Qwen 改图应用；
   *  krea2=海外 Krea2 文生图应用（两个海外引擎走消费级 Key） */
  photoEngine?: string
  /** Qwen 改图应用参数：画幅 / 百万像素 / 参考分辨率 */
  qwenAspectRatio?: string
  qwenMegapixels?: string
  qwenRefResolution?: string
  /** Qwen 改图应用档位：fast=高速档（缺省，原应用）；quality=质量档（新应用，更精细更慢） */
  qwenAppMode?: string
  /** Qwen 改图应用的 3 个 LoRA 槽（名称=应用内 LoRA 文件名，强度 0~1）；
   *  默认槽 1 为 NSFW 改图 LoRA 强度 0.8，其余为空/0；跟账号云同步 */
  qwenLoras?: Array<{ name: string; strength: number }>
  /** Krea2 文生图应用画幅 */
  kreaAspectRatio?: string
  /** 【已废弃，仅兼容老数据】万相 3.0 曾有一套独立的视频参数。现在万相与 Seedance
   *  共用下面的 videoRatio / videoDuration / videoResolution，这三个字段不再参与提交 */
  wanVideoResolution?: string
  wanVideoDuration?: string
  wanVideoRatio?: string
  /** 【已被 apiRoute 取代，仅兼容老端】视频路线。新代码只读 apiRoute；保存快照时
   *  三个字段写同一个值，老客户端读到的路线也一致 */
  videoRoute?: string
  /** 【已被 apiRoute 取代，仅兼容老端】豆包 Seedream 出图路线，理由同 videoRoute */
  seedreamRoute?: string
  /** /video 使用的视频模型 slug（缺省万相 3.0）。可用性跟路线绑定：
   *  Seedance 2.5 Flash 只有海外站有，切回国内时自动回落到默认模型 */
  videoModel?: string
  /** /video 画幅比例（缺省 9:16 竖版；2.5 国际版仅支持 adaptive，提交时代码兜底） */
  videoRatio?: string
  /** /video 生成时长秒数（"-1"=自动；缺省 "5"） */
  videoDuration?: string
  /** /video 分辨率（缺省 480p） */
  videoResolution?: string
  /** 管理员模式已解锁（跟随账号：这台设备输对密码后，同账号其他设备/刷新自动解锁） */
  adminUnlocked?: boolean
  /** 语音朗读偏好（跟随账号云同步；未登录时只落本机设备级缓存） */
  ttsPrefs?: {
    ttsOn?: boolean
    ttsAuto?: boolean
    ttsBrowserVoice?: boolean
    ttsEnNormalize?: boolean
    ttsSpeed?: number
    ttsHd?: boolean
    /** 朗读引擎供应方：minimax=小柔/克隆体系（默认），doubao=豆包 3.0 固定女声 */
    ttsProvider?: "minimax" | "doubao"
  } | null
  updatedAt?: number
}

export type UserSettingsRecord = {
  id: string
  rh_user_id: string
  prefs?: UserPrefs | null
  api_note?: string
  client_saved_at?: number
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
  return `${getPocketBaseUrl()}/api/user_settings`
}

export function currentSettingsOwnerId(): string {
  return String(decodeRhToken()?.sub || "").trim()
}

export async function fetchUserSettings(): Promise<UserSettingsRecord | null> {
  const owner = currentSettingsOwnerId()
  if (!owner) return null
  const q = new URLSearchParams({
    rh_user_id: owner,
    page: "1",
    perPage: "1",
    sort: "-updated",
  })
  const res = await fetch(`${baseUrl()}?${q.toString()}`, {
    method: "GET",
    credentials: "include",
    headers: authHeaders(),
  })
  if (res.status === 412 || res.status === 401) {
    throw Object.assign(new Error("请先登录后再同步设置"), {
      code: "rh_login_required",
      status: 412,
    })
  }
  if (!res.ok) throw new Error(`加载设置失败 (${res.status})`)
  const data = (await res.json()) as { items?: UserSettingsRecord[] }
  const items = Array.isArray(data.items) ? data.items : []
  return items[0] ?? null
}

let settingsWriteQueue: Promise<void> = Promise.resolve()

async function writeUserSettings(opts: {
  recordId?: string | null
  prefs: UserPrefs
  apiNote?: string
}): Promise<UserSettingsRecord> {
  const owner = currentSettingsOwnerId()
  if (!owner) {
    throw Object.assign(new Error("请先登录后再保存设置"), {
      code: "rh_login_required",
      status: 412,
    })
  }
  const clientSavedAt = Date.now()
  const current = await fetchUserSettings()
  const recordId = current?.id ?? null

  // 资产保护合并：写整包前先与云端现值做并集——某台设备拿着过期的本地副本
  // 保存设置时，不会再把别的设备刚上传的角色头像/参考图/音色/技能包冲掉。
  // 标量偏好仍以本次写入为准（remote 侧优先），角色卡按名字取 savedAt 较新者，
  // 删除过的角色靠墓碑名单防止从云端旧副本复活。
  const incoming: UserPrefs = { ...opts.prefs, updatedAt: clientSavedAt }
  const mergedPrefs = current?.prefs
    ? mergePrefsUnion(current.prefs, incoming)
    : incoming

  const body = {
    rh_user_id: owner,
    prefs: { ...mergedPrefs, updatedAt: clientSavedAt },
    // api_note 对应 PocketBase 的 2000 字符备注字段；完整技能包仍保存在 prefs JSON 中。
    api_note: String(opts.apiNote ?? opts.prefs.apiInput ?? "").slice(0, 2000),
    client_saved_at: clientSavedAt,
  }

  if (recordId) {
    // 预览代理偶尔会在同一条设置记录的连续 PATCH 期间返回 5xx；
    // 退避后重试，避免一次保存竞争把云端同步标成失败。
    let res: Response | null = null
    for (let attempt = 0; attempt < 3; attempt += 1) {
      res = await fetch(
        `${baseUrl()}/${encodeURIComponent(recordId)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: authHeaders(),
          body: JSON.stringify(body),
        },
      )
      if (res.status < 500 || res.status > 599 || attempt === 2) break
      await new Promise((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)))
    }
    if (!res) throw new Error("保存设置失败")
    if (res.status === 404) {
      return writeUserSettings({
        recordId: null,
        prefs: opts.prefs,
        apiNote: opts.apiNote,
      })
    }
    if (res.status === 412 || res.status === 401) {
      throw Object.assign(new Error("请先登录后再保存设置"), {
        code: "rh_login_required",
        status: 412,
      })
    }
    if (!res.ok) {
      const t = await res.text().catch(() => "")
      throw new Error(t || `保存设置失败 (${res.status})`)
    }
    return (await res.json()) as UserSettingsRecord
  }

  const res = await fetch(baseUrl(), {
    method: "POST",
    credentials: "include",
    headers: authHeaders(),
    body: JSON.stringify(body),
  })
  if (res.status === 412 || res.status === 401) {
    throw Object.assign(new Error("请先登录后再保存设置"), {
      code: "rh_login_required",
      status: 412,
    })
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "")
    throw new Error(t || `保存设置失败 (${res.status})`)
  }
  return (await res.json()) as UserSettingsRecord
}

export async function upsertUserSettings(opts: {
  recordId?: string | null
  prefs: UserPrefs
  apiNote?: string
}): Promise<UserSettingsRecord> {
  let releaseQueue!: () => void
  const previousWrite = settingsWriteQueue
  settingsWriteQueue = new Promise<void>((resolve) => {
    releaseQueue = resolve
  })
  await previousWrite
  try {
    return await writeUserSettings(opts)
  } finally {
    releaseQueue()
  }
}
