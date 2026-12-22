/**
 * 角色库共享层：类型 / 内置预设 / sanitize / JSON 导入导出 / 语音身份常量。
 * 数据经 UserPrefs.girlfriendPersonas 持久化（localStorage + 云同步），
 * Home 聊天页与 /personas 管理页读写同一份单一来源。
 */
import { toPermanentRhUrl } from "@/lib/photoPersist"
import { XIAOROU_SEEU_PERSONA } from "@/lib/presetXiaorouSeeu"

/** 角色绑定的语音身份：音色 + 一句气质描述 */
export type PersonaVoiceIdentity = {
  /** TTS 音色 id（内置 Energetic_Girl 或克隆音色 id）；空 = 跟随全局语音 */
  voiceId?: string
  /** 气质描述（一句人话，注入女友 system prompt 并在角色卡片展示） */
  toneNote?: string
  /** 该音色克隆时绑定的朗读引擎（克隆音色与引擎绑定，混用会失败） */
  engine?: CloneEngineSlug
  /** 用内置/跟随音色朗读时是否走 2.8-hd 旗舰引擎（缺省跟随全局 HD 开关） */
  hd?: boolean
}

/** 朗读引擎档位：老 02（存量克隆音色所在）、2.8-turbo（默认）、2.8-hd（最高音质，语气最自然，仅内置音色可用） */
export type TtsEngineSlug = "speech-02-turbo" | "speech-2.8-turbo" | "speech-2.8-hd"
/** callAigcAndPoll 用的模型 slug */
export const TTS_MODEL_BY_ENGINE: Record<TtsEngineSlug, string> = {
  "speech-02-turbo": "minimax-speech-02-turbo",
  "speech-2.8-turbo": "minimax-speech-2-8-turbo",
  "speech-2.8-hd": "minimax-speech-2-8-hd",
}
/** 克隆音色可选的引擎（voice-clone 只产这两系音色，hd 不适用） */
export type CloneEngineSlug = "speech-02-turbo" | "speech-2.8-turbo"

/**
 * 选朗读模型：内置预置音色走 2.8（新一代情绪表现好），preferHd 时升到 2.8-hd 旗舰音质；
 * 克隆音色优先走 2.8-turbo（语气最自然），明确标记为 02 系的按标记走。
 * 存量无标记的克隆音色默认试 2.8，调用方需带运行时回退（失败退 02 并写回标记，
 * 生成失败不计费，只多一次尝试）。
 */
export function resolveTtsModel(
  voiceId?: string,
  engineHint?: string,
  preferHd?: boolean,
): string {
  if (
    engineHint === "speech-02-turbo" ||
    engineHint === "speech-2.8-turbo" ||
    engineHint === "speech-2.8-hd"
  ) {
    return TTS_MODEL_BY_ENGINE[engineHint]
  }
  if (!voiceId || voiceId === BUILTIN_TTS_VOICE) {
    // 内置音色=小柔（克隆 voice_id）：固定走克隆绑定的标准引擎，HD 开关对她不生效
    if (voiceId === CLONE_VOICE_ID) {
      return TTS_MODEL_BY_ENGINE["speech-2.8-turbo"]
    }
    return preferHd
      ? TTS_MODEL_BY_ENGINE["speech-2.8-hd"]
      : TTS_MODEL_BY_ENGINE["speech-2.8-turbo"]
  }
  return TTS_MODEL_BY_ENGINE["speech-2.8-turbo"]
}

/** 克隆音色的朗读回退引擎（2.8 试读失败时用） */
export const CLONE_FALLBACK_TTS_MODEL = "minimax-speech-02-turbo"

/**
 * 豆包语音合成 3.0：与 MiniMax 体系并存的另一套朗读引擎。
 * 关键差异（决定了上层分流逻辑）：
 *  - 只认豆包自己的音色 voiceId，不识别小柔/克隆音色，也没有声音克隆能力；
 *  - 没有 emotion 情绪档，情绪只能靠语速 speed / 音调 pitch 偏移模拟（复用 EMOTION_PROSODY）。
 * 因此切到豆包引擎时一律用其内置女声，忽略当前克隆/内置音色与 HD 开关。
 */
export const DOUBAO_TTS_MODEL = "doubao-seed-tts-3-0"
/** 豆包默认女声「团子」（接口必填 voiceId 的缺省值） */
export const DOUBAO_TTS_VOICE_ID = "multi_female_tuanzi_v3_uranus_bigtts"

/** 朗读引擎供应方：minimax=现有小柔/克隆体系，doubao=豆包 3.0 固定女声 */
export type TtsProviderSlug = "minimax" | "doubao"

/** 朗读情绪引擎值（MiniMax emotion 参数只认这 7 档） */
export type TtsEngineEmotion =
  | "happy"
  | "sad"
  | "angry"
  | "fearful"
  | "disgusted"
  | "surprised"
  | "neutral"

/**
 * 女友的中文心情词 → 朗读参数：引擎 emotion 档 + MiniMax 文本内嵌语气提示。
 * speech-02/2.x 支持在正文里插「(语气词)」括号提示，实测能显著摆脱机械平读；
 * cue 会在朗读文本开头注入成 (温柔地) 这样的提示，聊天气泡正文不受影响。
 */
const TONE_TO_TTS: Record<string, { emotion: TtsEngineEmotion; cue?: string }> = {
  happy: { emotion: "happy" },
  sad: { emotion: "sad" },
  angry: { emotion: "angry" },
  fearful: { emotion: "fearful" },
  disgusted: { emotion: "disgusted" },
  surprised: { emotion: "surprised" },
  neutral: { emotion: "neutral" },
  开心: { emotion: "happy" },
  兴奋: { emotion: "happy", cue: "兴奋地" },
  雀跃: { emotion: "happy", cue: "雀跃地" },
  撒娇: { emotion: "happy", cue: "撒娇地" },
  嗲: { emotion: "happy", cue: "嗲声嗲气地" },
  调皮: { emotion: "happy", cue: "调皮地" },
  得意: { emotion: "happy", cue: "得意地" },
  害羞: { emotion: "happy", cue: "害羞地" },
  心动: { emotion: "happy", cue: "心动地" },
  感动: { emotion: "happy", cue: "感性地" },
  温柔: { emotion: "neutral", cue: "温柔地" },
  平静: { emotion: "neutral" },
  淡定: { emotion: "neutral" },
  高冷: { emotion: "neutral", cue: "淡淡的" },
  冷淡: { emotion: "neutral", cue: "淡淡的" },
  困倦: { emotion: "neutral", cue: "困倦地" },
  敷衍: { emotion: "neutral", cue: "敷衍地" },
  傲娇: { emotion: "angry", cue: "傲娇地" },
  嘴硬: { emotion: "angry", cue: "嘴硬地" },
  闹别扭: { emotion: "angry", cue: "闹别扭地" },
  别扭: { emotion: "angry", cue: "别扭地" },
  生气: { emotion: "angry" },
  恼: { emotion: "angry", cue: "恼火地" },
  委屈: { emotion: "sad", cue: "委屈地" },
  难过: { emotion: "sad" },
  想哭: { emotion: "sad", cue: "带着哭腔" },
  低落: { emotion: "sad", cue: "低落地" },
  郁闷: { emotion: "sad", cue: "闷闷地" },
  担心: { emotion: "fearful", cue: "担心地" },
  紧张: { emotion: "fearful", cue: "紧张地" },
  害怕: { emotion: "fearful" },
  慌: { emotion: "fearful", cue: "慌慌张张地" },
  嫌弃: { emotion: "disgusted", cue: "嫌弃地" },
  吐槽: { emotion: "disgusted", cue: "吐槽地" },
  无语: { emotion: "disgusted", cue: "无语地" },
  惊喜: { emotion: "surprised" },
  惊讶: { emotion: "surprised" },
  呆: { emotion: "surprised", cue: "愣愣地" },
}

/** 心情词 → 朗读参数；认不出的词温和兜底（happy + 无提示） */
export function toneToTts(tone?: string): {
  emotion: TtsEngineEmotion
  cue?: string
} {
  if (!tone) return { emotion: "happy" }
  const hit = TONE_TO_TTS[tone.trim().toLowerCase()] ?? TONE_TO_TTS[tone.trim()]
  return hit ?? { emotion: "happy" }
}

/**
 * 用户在聊天里的自我身份（点自己气泡上的名字即可设置）：
 * 头像显示在自己的消息旁，称呼与自我描述会注入女友的 system，让她按这个身份和你相处。
 */
export type UserIdentity = {
  /** 你希望她怎么称呼你（显示在聊天气泡的名字位） */
  name?: string
  /** 站内持久头像（data:image 或 / 路径）；显示在你自己的气泡旁 */
  avatarUrl?: string
  /** 身份自述（一句话：职业/和她的关系/想被怎么对待…） */
  note?: string
}

export function sanitizeUserIdentity(raw: unknown): UserIdentity | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const u = raw as Record<string, unknown>
  const name =
    typeof u.name === "string" && u.name.trim()
      ? u.name.trim().slice(0, 20)
      : undefined
  const avatarUrl =
    typeof u.avatarUrl === "string" &&
    /^(https?:\/\/|\/|data:image\/)/.test(u.avatarUrl.trim())
      ? u.avatarUrl.trim()
      : undefined
  const note =
    typeof u.note === "string" && u.note.trim()
      ? u.note.trim().slice(0, 500)
      : undefined
  return name || avatarUrl || note ? { name, avatarUrl, note } : undefined
}

/** 角色性别：缺省 female（存量角色卡不带这个字段，一律按女性处理） */
export type PersonaGender = "female" | "male"

/** 女友聊天：用户自定义角色（名字/头像/基础设定/角色 Details/聊天示例/语音身份） */
export type GirlfriendPersona = {
  name: string
  /** 角色性别：缺省女性；男生角色在聊天与返图模板里走男性人称与规范 */
  gender?: PersonaGender
  /** 角色头像图片 URL（她会"认识"照片里的自己）；站内 / 路径或 data:image 持久头像 */
  avatarUrl?: string
  /** 返图参考图：用她开聊天时自动成为 /image 返图的底图；没设置时用系统预制图 */
  refImageUrl?: string
  /** 基础设定 */
  basic: string
  /** 角色 Details */
  detail?: string
  /** 聊天示例（语气参照） */
  example?: string
  /** 存入角色库的时间戳（列表去重/排序用；内置预设固定为 1） */
  savedAt?: number
  /** 使用次数（每开一次和她的会话 +1） */
  usedCount?: number
  /** 最近一次用来开聊天的时间 */
  lastUsedAt?: number
  /** 第一次用来开聊天的时间（纪念日基准） */
  firstUsedAt?: number
  /** 置顶的常用角色排在列表最前 */
  pinned?: boolean
  /** 语音身份：她的音色 + 说话气质（朗读与文案都跟着角色走） */
  voiceIdentity?: PersonaVoiceIdentity
  /** 世界书（Lorebook）：按关键词触发注入的背景设定条目，兼容酒馆 character_book */
  worldBook?: PersonaWorldBook
  /** 周围人物（NPC）：她世界里的其他角色；导入角色卡时自动从 npc 类字段提取，没有则无 */
  npcs?: PersonaNpc[]
}

/* ===== 周围人物（NPC）：角色卡导入时自动提取 ===== */

/** 一个 NPC：名字 + 设定描述（名字可为空 = 整段匿名描述） */
export type PersonaNpc = {
  name: string
  description: string
}

/** NPC 容量红线（随角色进 prefs 云同步，必须封顶） */
const NPC_MAX_COUNT = 30
const NPC_NAME_MAX = 40
const NPC_DESC_MAX = 2000
const NPC_TOTAL_MAX = 30000

/** 单行「名字：描述」解析（支持 : ： - — | ｜ 分隔；无分隔则整行当描述） */
function splitNpcLine(raw: string): PersonaNpc | undefined {
  const line = raw.trim()
  if (!line) return undefined
  const m = line.match(
    /^([^:：\-—|｜\n]{1,40})\s*(?:[:：]|--|——|[-—|｜])\s*(.+)$/s,
  )
  if (m && m[2].trim()) {
    return {
      name: m[1].trim().slice(0, NPC_NAME_MAX),
      description: m[2].trim().slice(0, NPC_DESC_MAX),
    }
  }
  return { name: "", description: line.slice(0, NPC_DESC_MAX) }
}

/** 字符串块 → NPC 列表（按换行拆条） */
function npcsFromText(text: string): PersonaNpc[] {
  return text
    .split(/\n+/)
    .map((line) => splitNpcLine(line))
    .filter((n): n is PersonaNpc => !!n && !!n.description.trim())
}

/** 对象形态的 NPC（{name, description} 各类键名）→ 归一化 */
function npcFromObject(raw: Record<string, unknown>): PersonaNpc | undefined {
  const pick = (keys: string[]): string => {
    for (const k of Object.keys(raw)) {
      if (keys.includes(k.toLowerCase().replace(/[\s_]/g, ""))) {
        const v = raw[k]
        if (typeof v === "string" && v.trim()) return v.trim()
      }
    }
    return ""
  }
  const name = pick(["name", "名字", "姓名", "称呼", "角色名", "title"])
  const description = pick([
    "description",
    "desc",
    "设定",
    "介绍",
    "简介",
    "描述",
    "content",
    "profile",
  ])
  if (!name && !description) return undefined
  return {
    name: name.slice(0, NPC_NAME_MAX),
    description: (description || "（卡里没写描述）").slice(0, NPC_DESC_MAX),
  }
}

/**
 * 任意形态的 NPC 字段 → 归一化列表：
 * 字符串（多行拆条）/ 字符串数组 / 对象数组 / { 名字: 描述 } 映射都吃；
 * 去重后封顶（条数与总字数），防止撑爆存档。
 */
export function sanitizeNpcList(raw: unknown): PersonaNpc[] | undefined {
  let collected: PersonaNpc[] = []
  if (typeof raw === "string") {
    collected = npcsFromText(raw)
  } else if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") collected.push(...npcsFromText(item))
      else if (item && typeof item === "object" && !Array.isArray(item)) {
        const npc = npcFromObject(item as Record<string, unknown>)
        if (npc) collected.push(npc)
      }
    }
  } else if (raw && typeof raw === "object") {
    // { "小雨": "她的室友…", … } 名字→描述映射
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value === "string" && value.trim()) {
        collected.push({
          name: key.trim().slice(0, NPC_NAME_MAX),
          description: value.trim().slice(0, NPC_DESC_MAX),
        })
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        const npc = npcFromObject(value as Record<string, unknown>)
        if (npc) collected.push({ ...npc, name: npc.name || key.trim().slice(0, NPC_NAME_MAX) })
      }
    }
  }
  // 去重（同名同描述只留一条）+ 封顶
  const seen = new Set<string>()
  const list: PersonaNpc[] = []
  let total = 0
  for (const npc of collected) {
    const sig = `${npc.name}|${npc.description}`
    if (seen.has(sig)) continue
    seen.add(sig)
    if (list.length >= NPC_MAX_COUNT) break
    if (total + npc.description.length > NPC_TOTAL_MAX) break
    total += npc.description.length
    list.push(npc)
  }
  return list.length ? list : undefined
}

/** NPC 列表 → 编辑框文本（一行一个，「名字：描述」） */
export function npcListToText(npcs?: PersonaNpc[]): string {
  if (!npcs?.length) return ""
  return npcs
    .map((n) => (n.name ? `${n.name}：${n.description}` : n.description))
    .join("\n")
}

/* ===== 世界书（Lorebook / World Info，兼容 SillyTavern 规则） ===== */

/** 世界书单条条目：触发词命中才注入的设定段落 */
export type WorldBookEntry = {
  /** 条目 id（酒馆的 uid；本站内保证唯一） */
  id: number
  /** 主触发词：任一命中即激活（酒馆的 key/keys） */
  keys: string[]
  /** 次级触发词：selective 时要求同时命中（酒馆的 keysecondary/secondary_keys） */
  secondaryKeys: string[]
  /** 条目名（酒馆的 comment），列表展示用 */
  comment: string
  /** 注入的设定正文 */
  content: string
  /** 常驻注入：不看触发词，每轮都带上 */
  constant: boolean
  /** 次级触发词生效（酒馆的 selective） */
  selective: boolean
  /** 停用后保留数据但不注入 */
  enabled: boolean
  /** 注入位置：before_char=角色定义前 / after_char=角色定义后 */
  position: "before_char" | "after_char"
  /** 排序值：越小越优先，超预算时从大到小舍弃（酒馆的 insert/insertion_order） */
  order: number
  /** 触发词大小写敏感（酒馆的 case_sensitive） */
  caseSensitive: boolean
  /** 激活概率 0~100（酒馆的 probability；100=必激活） */
  probability: number
  /** 单条扫描深度：只看最近 N 条消息；缺省跟随书级 scanDepth */
  scanDepth?: number
}

/** 角色绑定的世界书 */
export type PersonaWorldBook = {
  /** 书名（展示用） */
  name?: string
  /** 书级扫描深度：触发词在最近 N 条消息里找（酒馆默认 2） */
  scanDepth: number
  /** 递归扫描：已激活条目的正文也继续匹配触发词（酒馆的 recursive_scanning） */
  recursiveScanning: boolean
  entries: WorldBookEntry[]
}

/** 世界书容量红线：角色库整体走 localStorage + 云端 prefs，必须封顶 */
export const WORLD_BOOK_MAX_ENTRIES = 100
const WORLD_BOOK_ENTRY_CONTENT_MAX = 3000
const WORLD_BOOK_TOTAL_CONTENT_MAX = 60000
const WORLD_BOOK_KEYS_MAX = 30
/** 单轮注入正文的字符预算（超出按 order 从大到小舍弃） */
const WORLD_BOOK_INJECT_MAX_CHARS = 12000

function toKeyArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((k): k is string => typeof k === "string" && !!k.trim())
      .map((k) => k.trim().slice(0, 64))
      .slice(0, WORLD_BOOK_KEYS_MAX)
  }
  // 有的导出把触发词写成逗号分隔字符串
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .split(/[,，]/)
      .map((k) => k.trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, WORLD_BOOK_KEYS_MAX)
  }
  return []
}

function toFiniteInt(raw: unknown, fallback: number): number {
  const n = typeof raw === "number" ? raw : Number(raw)
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

/**
 * 清洗/归一化一条世界书条目：同时吃两种字段名——
 * 酒馆内部导出（uid/key/keysecondary/insert）与角色卡 spec v2 的
 * character_book（id/keys/secondary_keys/insertion_order），以及本站自己的格式。
 */
export function sanitizeWorldBookEntry(
  raw: unknown,
  fallbackId: number,
): WorldBookEntry | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const e = raw as Record<string, unknown>
  const content =
    typeof e.content === "string" ? e.content.trim() : ""
  if (!content) return undefined
  const id = toFiniteInt(e.id ?? e.uid ?? e.keyId, fallbackId)
  const position =
    e.position === "after_char" || e.position === "after_depth"
      ? "after_char"
      : "before_char"
  const probability = Math.min(
    100,
    Math.max(0, toFiniteInt(e.probability, 100)),
  )
  const scanDepthRaw = e.scanDepth ?? e.scan_depth
  const scanDepth =
    scanDepthRaw == null
      ? undefined
      : Math.min(50, Math.max(1, toFiniteInt(scanDepthRaw, 2)))
  return {
    id,
    keys: toKeyArray(e.keys ?? e.key),
    secondaryKeys: toKeyArray(e.secondaryKeys ?? e.secondary_keys ?? e.keysecondary),
    comment:
      typeof e.comment === "string" && e.comment.trim()
        ? e.comment.trim().slice(0, 100)
        : typeof e.name === "string" && e.name.trim()
          ? e.name.trim().slice(0, 100)
          : "",
    content: content.slice(0, WORLD_BOOK_ENTRY_CONTENT_MAX),
    constant: e.constant === true,
    selective: e.selective === true,
    // 酒馆条目缺省 enabled=true；显式 false 才停用
    enabled: e.enabled !== false,
    position,
    order: toFiniteInt(
      e.order ?? e.insert ?? e.insertion_order,
      100,
    ),
    caseSensitive: e.caseSensitive === true || e.case_sensitive === true,
    probability,
    ...(e.useProbability === false ? { probability: 100 } : {}),
    ...(scanDepth ? { scanDepth } : {}),
  }
}

/** 清洗整本世界书（本站格式或酒馆格式都吃）；没有有效条目返回 undefined */
export function sanitizeWorldBook(raw: unknown): PersonaWorldBook | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const book = raw as Record<string, unknown>
  const entriesRaw = book.entries
  const list = Array.isArray(entriesRaw)
    ? entriesRaw
    : entriesRaw && typeof entriesRaw === "object"
      ? // 酒馆导出的 entries 是 { "0": {...}, "1": {...} } 映射
        Object.values(entriesRaw as Record<string, unknown>)
      : []
  const entries: WorldBookEntry[] = []
  const usedIds = new Set<number>()
  let total = 0
  for (let i = 0; i < list.length && entries.length < WORLD_BOOK_MAX_ENTRIES; i++) {
    const entry = sanitizeWorldBookEntry(list[i], i)
    if (!entry) continue
    // id 撞车（两种来源混合导入）时重排，保证列表内唯一
    let id = entry.id
    while (usedIds.has(id)) id += 1
    usedIds.add(id)
    if (total + entry.content.length > WORLD_BOOK_TOTAL_CONTENT_MAX) break
    total += entry.content.length
    entries.push({ ...entry, id })
  }
  if (!entries.length) return undefined
  return {
    ...(typeof book.name === "string" && book.name.trim()
      ? { name: book.name.trim().slice(0, 100) }
      : {}),
    scanDepth: Math.min(
      50,
      Math.max(1, toFiniteInt(book.scanDepth ?? book.scan_depth, 2)),
    ),
    recursiveScanning:
      book.recursiveScanning === true || book.recursive_scanning === true,
    entries,
  }
}

/**
 * 从任意 JSON 对象里找世界书：兼容
 * - 酒馆角色卡内嵌 character_book（spec v2/v3）
 * - 独立世界书导出 { entries: {...} } / { entries: [...] } / { originalData: { entries } }
 * - 本站导出的 worldBook / world_book 字段
 * - 裸条目数组
 */
export function parseWorldBookFromAny(raw: unknown): PersonaWorldBook | undefined {
  if (!raw) return undefined
  if (Array.isArray(raw)) return sanitizeWorldBook({ entries: raw })
  if (typeof raw !== "object") return undefined
  const obj = raw as Record<string, unknown>
  const candidates: unknown[] = [
    obj.character_book,
    obj.worldBook,
    obj.world_book,
    obj.originalData,
    obj,
  ]
  for (const c of candidates) {
    const book = sanitizeWorldBook(c)
    if (book) return book
  }
  return undefined
}

/** 独立世界书 JSON 文本 → 世界书（导入入口用；不是世界书文件给中文报错） */
export function parseWorldBookJsonText(
  text: string,
): { book?: PersonaWorldBook; error?: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: "JSON 格式不对，检查一下括号和引号再导入" }
  }
  const book = parseWorldBookFromAny(data)
  if (!book) {
    return {
      error:
        "这个 JSON 里没读到世界书条目——支持酒馆世界书导出（entries）和角色卡内嵌的 character_book",
    }
  }
  return { book }
}

/**
 * 世界书激活（对齐酒馆规则）：
 * - constant 条目无条件注入；其余条目主触发词在最近 scanDepth 条消息文本里命中才注入
 * - selective 且有次级触发词时，要求同窗口内次级触发词也命中
 * - recursiveScanning 开启时，已激活条目的正文继续作为触发词匹配源（多轮链式激活）
 * - probability<100 的条目按概率掷骰
 * - 全部激活项按 order 升序注入，总量超预算时舍弃 order 大的
 * scanTexts：参与扫描的消息文本，旧→新排列（调用方给最近 N 条即可）。
 */
export function activateWorldBook(
  book: PersonaWorldBook | undefined,
  scanTexts: string[],
): { before: string; after: string; count: number } {
  const empty = { before: "", after: "", count: 0 }
  if (!book?.entries?.length) return empty
  const enabled = book.entries.filter(
    (e) => e.enabled !== false && !!e.content?.trim(),
  )
  if (!enabled.length) return empty
  const bookDepth = Math.min(50, Math.max(1, book.scanDepth || 2))
  const texts = scanTexts.filter(
    (t): t is string => typeof t === "string" && !!t.trim(),
  )
  const matchKeys = (haystack: string, keys: string[], caseSensitive: boolean) => {
    if (!keys.length || !haystack) return false
    const hay = caseSensitive ? haystack : haystack.toLowerCase()
    return keys.some((k) => {
      const key = caseSensitive ? k : k.toLowerCase()
      return !!key && hay.includes(key)
    })
  }
  const activated = new Map<number, WorldBookEntry>()
  const tryActivate = (e: WorldBookEntry): boolean => {
    if (activated.has(e.id)) return false
    if (e.probability < 100 && Math.random() * 100 >= e.probability) return false
    activated.set(e.id, e)
    return true
  }
  for (const e of enabled) {
    if (e.constant) {
      tryActivate(e)
      continue
    }
    if (!e.keys.length) continue
    const depth = e.scanDepth ?? bookDepth
    const hay = texts.slice(-depth).join("\n")
    if (!matchKeys(hay, e.keys, e.caseSensitive)) continue
    if (
      e.selective &&
      e.secondaryKeys.length &&
      !matchKeys(hay, e.secondaryKeys, e.caseSensitive)
    ) {
      continue
    }
    tryActivate(e)
  }
  // 递归扫描：已激活条目的正文继续触发别的条目，直到没有新增（上限防死循环）
  if (book.recursiveScanning) {
    for (let round = 0; round < 10; round++) {
      let grew = false
      const contentHay = [...activated.values()]
        .map((e) => e.content)
        .join("\n")
      for (const e of enabled) {
        if (activated.has(e.id) || !e.keys.length) continue
        if (!matchKeys(contentHay, e.keys, e.caseSensitive)) continue
        if (
          e.selective &&
          e.secondaryKeys.length &&
          !matchKeys(contentHay, e.secondaryKeys, e.caseSensitive)
        ) {
          continue
        }
        if (tryActivate(e)) grew = true
      }
      if (!grew) break
    }
  }
  if (!activated.size) return empty
  const sorted = [...activated.values()].sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100),
  )
  const kept: WorldBookEntry[] = []
  let total = 0
  for (const e of sorted) {
    if (total + e.content.length > WORLD_BOOK_INJECT_MAX_CHARS && kept.length) {
      continue
    }
    kept.push(e)
    total += e.content.length
  }
  const fmt = (arr: WorldBookEntry[]) =>
    arr
      .map((e) => {
        const label = e.comment?.trim() || e.keys[0] || "设定"
        return `◆ ${label}：${e.content.trim()}`
      })
      .join("\n")
  const beforeList = kept.filter((e) => e.position !== "after_char")
  const afterList = kept.filter((e) => e.position === "after_char")
  return {
    before: beforeList.length ? fmt(beforeList) : "",
    after: afterList.length ? fmt(afterList) : "",
    count: kept.length,
  }
}

/** 合并两本世界书：书级设置以 base 为主，incoming 条目重排 id 后追加（超容量截断） */
export function mergeWorldBooks(
  base: PersonaWorldBook | undefined,
  incoming: PersonaWorldBook,
): PersonaWorldBook {
  if (!base?.entries?.length) return incoming
  let nextId = Math.max(0, ...base.entries.map((e) => e.id)) + 1
  const appended = incoming.entries.map((e) => ({ ...e, id: nextId++ }))
  const merged = sanitizeWorldBook({
    ...base,
    entries: [...base.entries, ...appended],
  })
  return merged ?? base
}

/** 新建空白世界书（编辑器里「新建条目」时兜底） */
export function emptyWorldBook(): PersonaWorldBook {
  return { scanDepth: 2, recursiveScanning: false, entries: [] }
}

/** 世界书 → 酒馆角色卡 spec v2 的 character_book 形态（导出 JSON 用，酒馆可直接读） */
export function worldBookToCharacterBook(book: PersonaWorldBook) {
  return {
    ...(book.name ? { name: book.name } : {}),
    scan_depth: book.scanDepth,
    recursive_scanning: book.recursiveScanning,
    entries: book.entries.map((e) => ({
      id: e.id,
      keys: e.keys,
      secondary_keys: e.secondaryKeys,
      comment: e.comment,
      content: e.content,
      constant: e.constant,
      selective: e.selective,
      insertion_order: e.order,
      enabled: e.enabled,
      position: e.position,
      case_sensitive: e.caseSensitive,
      ...(e.probability < 100
        ? { probability: e.probability, useProbability: true }
        : {}),
      ...(e.scanDepth ? { scan_depth: e.scanDepth } : {}),
    })),
  }
}

/** 世界书 → 酒馆「世界书导出」同款文件（entries 为 uid 映射，酒馆 World Info 可直接导入） */
export function downloadWorldBookJson(persona: GirlfriendPersona) {
  const book = persona.worldBook
  if (!book?.entries?.length) return
  const entries: Record<string, unknown> = {}
  for (const e of book.entries) {
    entries[String(e.id)] = {
      uid: e.id,
      key: e.keys,
      keysecondary: e.secondaryKeys,
      comment: e.comment,
      content: e.content,
      constant: e.constant,
      selective: e.selective,
      insert: e.order,
      order: e.order,
      enabled: e.enabled,
      position: e.position,
      case_sensitive: e.caseSensitive,
      probability: e.probability,
      useProbability: e.probability < 100,
      ...(e.scanDepth ? { scanDepth: e.scanDepth } : {}),
    }
  }
  downloadJson(
    {
      ...(book.name ? { name: book.name } : {}),
      scan_depth: book.scanDepth,
      recursive_scanning: book.recursiveScanning,
      entries,
    },
    `${(book.name || persona.name || "世界书").trim()}-世界书.json`,
  )
}

/** 克隆音色固定用这个名字：重复克隆 = 覆盖更新，跨设备登录后即可复用 */
/**
 * 系统预制返图参考图：所有女友会话默认以这张图为 /image 返图底图，
 * 不需要上传也不需要管理员解锁；用户仍可随时换成自己的图。
 * 用永久 CDN 链接（不带签名参数，不会过期）。
 */
export const DEFAULT_GIRLFRIEND_REF_IMAGE =
  "https://rh-images-switch.xiaoyaoyou.com/input/openapi/1da40e3a6adfeb39677bdd986127986c66c47f89709e59070e5322169fbe4a3e.png"

/** 系统预设参考图库：四张图分别作为四个参考图栏位的内置默认图，
 *  所有用户打开即用、随时切换；上传自己的照片会覆盖对应栏位，清空后恢复默认图。 */
export const PRESET_REF_IMAGES: { url: string; label: string }[] = [
  { url: DEFAULT_GIRLFRIEND_REF_IMAGE, label: "系统预置图" },
  {
    url: "https://rh-images-switch.xiaoyaoyou.com/input/openapi/93445839e145639b3998de97ac797fbfc9ce599d52801752c96ce653c73dad4b.png",
    label: "预设图 2",
  },
  {
    url: "https://rh-images-switch.xiaoyaoyou.com/input/openapi/4cb20b462c889caac3fda4e44dd16b78c26d8f1da462da6e6bc20661967e4bed.png",
    label: "预设图 3",
  },
  {
    url: "https://rh-images-switch.xiaoyaoyou.com/input/openapi/0c38e88d9d3cadc68999c1fced0c2a7dd7b904936c918d5e38439ea6eb1cc50d.png",
    label: "预设图 4",
  },
]

/** 四张内置参考图的 URL 集合：永久 CDN 链接（不带签名参数不会过期），
 *  返图前不需要像用户上传图那样重新上传换新链接 */
export const PRESET_REF_IMAGE_URLS: ReadonlySet<string> = new Set(
  PRESET_REF_IMAGES.map((x) => x.url),
)

/** 该 URL 是不是系统内置参考图（四张之一） */
export function isPresetRefImage(url?: string): boolean {
  return !!url && PRESET_REF_IMAGE_URLS.has(url)
}

/** 栏位 i 的系统内置默认图：四个栏位各一张，清空栏位自定义图后恢复成它 */
export function defaultRefImageForSlot(index: number): string {
  return PRESET_REF_IMAGES[index]?.url || DEFAULT_GIRLFRIEND_REF_IMAGE
}

export const CLONE_VOICE_ID = "vibex-gf-voice"
/** 小柔音色：创作者已在平台建好的克隆音色（voice_id 即克隆目标 ID） */
export const XIAOROU_VOICE_NAME = "小柔音色"
/** 旧内置音色（元气女声）：不再作为新选项提供，仅引擎分支与存量数据兼容 */
export const LEGACY_BUILTIN_TTS_VOICE = "Energetic_Girl"
/** 内置音色 = 小柔：所有用户打开即用，无需上传克隆 */
export const BUILTIN_TTS_VOICE = CLONE_VOICE_ID
export const BUILTIN_TTS_VOICE_LABEL = "内置音色 · 小柔"

/**
 * 气质描述预设（角色卡一键填入）：覆盖常见的二次元人设挂。
 * 全部按「成年恋人之间」的语气气质来写——撩人、黏人、傲娇都可以，
 * 不涉及未成年人设定，不写露骨性行为描述，符合平台内容规范。
 */
export const TONE_NOTE_PRESETS: { label: string; note: string }[] = [
  { label: "傲娇", note: "傲娇口是心非，越喜欢越嘴硬，被撩到就慌乱加速说话，转头又小声补一句真心话" },
  { label: "温柔青梅", note: "元气满满的青梅竹马，说话熟稔随意爱翻旧账，偶尔撒个娇，照顾人不着痕迹" },
  { label: "高冷御姐", note: "高冷御姐音，语速慢、尾音慵懒，说话成熟带刺又撩人，看穿一切似的调戏你" },
  { label: "病娇", note: "爱意浓得化不开的病娇，时刻想知道你在干嘛、和谁说话，被冷落就阴郁碎碎念，哄好了又甜得发腻" },
  { label: "小恶魔", note: "坏心眼小恶魔系，专挑逗人的话说，句尾带钩子，看你害羞就得意地笑，其实自己先脸红" },
  { label: "三无", note: "面无表情的三无少女，字少句短语气平，偶尔蹦出的真心话杀伤力极大，被夸会沉默很久再回一个字" },
  { label: "辣妹", note: "辣妹系口吻随意松散，喜欢就直接说喜欢，毫不扭捏，说话带感叹号和大笑，热情得烫人" },
  { label: "中二", note: "中二病晚期，自称被封印的存在，说话必带宏大设定，被当真就瞬间破功变慌张的普通女孩子" },
  { label: "软糯黏人", note: "软糯黏人精，句尾爱拖长音带语气词，动不动就要抱抱，分开一会儿就说想你了" },
  { label: "大胆撩人", note: "成熟大胆，说话暧昧带撩，喜欢贴着你的耳朵讲悄悄话那种距离感，看你招架不住就笑" },
  { label: "毒舌关心", note: "毒舌但心软，嘴上嫌弃你句句为你好，骂完就偷偷帮你把事情记下来，被拆穿就恼羞成怒" },
  { label: "天然呆", note: "天然呆，说话慢半拍经常理解错意思，错得理直气壮又可爱，偶尔一句话意外地一针见血" },
]

/** 角色卡片「语音身份小标」的音色可读名 */
export function personaVoiceLabel(
  persona: GirlfriendPersona,
  customVoiceId?: string,
  customVoiceName?: string,
): string {
  const id = persona.voiceIdentity?.voiceId?.trim()
  if (!id) return "跟随全局语音"
  if (id === BUILTIN_TTS_VOICE) return BUILTIN_TTS_VOICE_LABEL
  if (id === LEGACY_BUILTIN_TTS_VOICE) return "内置音色 · 元气女声"
  if (customVoiceId && id === customVoiceId) return customVoiceName || "我的克隆音色"
  return id
}

export function sanitizeGirlfriendPersona(
  raw: unknown,
): GirlfriendPersona | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const p = raw as Record<string, unknown>
  const basic = typeof p.basic === "string" ? p.basic.trim() : ""
  if (!basic) return undefined
  const identityRaw = p.voiceIdentity
  const voiceIdentity =
    identityRaw && typeof identityRaw === "object"
      ? (() => {
          const v = identityRaw as Record<string, unknown>
          const voiceId =
            typeof v.voiceId === "string" && v.voiceId.trim()
              ? v.voiceId.trim().slice(0, 64)
              : undefined
          const toneNote =
            typeof v.toneNote === "string" && v.toneNote.trim()
              ? v.toneNote.trim().slice(0, 100)
              : undefined
          const engine =
            v.engine === "speech-02-turbo" || v.engine === "speech-2.8-turbo"
              ? (v.engine as CloneEngineSlug)
              : undefined
          const hd = v.hd === true ? true : undefined
          return voiceId || toneNote || hd
            ? { voiceId, toneNote, engine, hd }
            : undefined
        })()
      : undefined
  return {
    name: typeof p.name === "string" ? p.name.trim().slice(0, 20) : "",
    avatarUrl:
      typeof p.avatarUrl === "string" &&
      /^(https?:\/\/|\/|data:image\/)/.test(p.avatarUrl.trim())
        ? p.avatarUrl.trim()
        : undefined,
    refImageUrl:
      typeof p.refImageUrl === "string" &&
      /^(https?:\/\/|\/)/.test(p.refImageUrl.trim())
        ? toPermanentRhUrl(p.refImageUrl.trim())
        : undefined,
    basic: basic.slice(0, 20000),
    detail:
      typeof p.detail === "string" && p.detail.trim()
        ? p.detail.trim().slice(0, 20000)
        : undefined,
    example:
      typeof p.example === "string" && p.example.trim()
        ? p.example.trim().slice(0, 8000)
        : undefined,
    savedAt:
      typeof p.savedAt === "number" && Number.isFinite(p.savedAt)
        ? p.savedAt
        : undefined,
    usedCount:
      typeof p.usedCount === "number" && Number.isFinite(p.usedCount)
        ? Math.max(0, Math.floor(p.usedCount))
        : undefined,
    lastUsedAt:
      typeof p.lastUsedAt === "number" && Number.isFinite(p.lastUsedAt)
        ? p.lastUsedAt
        : undefined,
    firstUsedAt:
      typeof p.firstUsedAt === "number" && Number.isFinite(p.firstUsedAt)
        ? p.firstUsedAt
        : undefined,
    pinned: p.pinned === true ? true : undefined,
    gender:
      p.gender === "male" ? "male" : p.gender === "female" ? "female" : undefined,
    voiceIdentity,
    worldBook: sanitizeWorldBook(p.worldBook),
    npcs: sanitizeNpcList(p.npcs),
  }
}

/** 内置预设角色的固定 savedAt（跟用户自存角色的 Date.now() 区分，用于识别/删卡） */
export const PRESET_SAVED_AT = 1
/**
 * 内置预设角色：所有人开箱即用；用户存了同名角色会顶掉预设。
 * 只内置用户定稿的「小柔seeu」完整角色卡（含 data:image 头像与语音身份）。
 */
export const PRESET_GIRLFRIEND_PERSONAS: GirlfriendPersona[] = [
  { ...XIAOROU_SEEU_PERSONA, savedAt: PRESET_SAVED_AT },
]
/** 把内置预设合进用户角色列表：预设排最前；同名用户角色顶掉预设；用户删过的预设不再注入 */
export function mergePresetPersonas(
  stored: GirlfriendPersona[],
  dismissed?: unknown,
): GirlfriendPersona[] {
  const dismissedSet = new Set(
    Array.isArray(dismissed)
      ? dismissed.filter((n): n is string => typeof n === "string")
      : [],
  )
  // 预设被使用后会物化进用户库（savedAt 固定为 PRESET_SAVED_AT）。
  // 这类副本一律剔除：仍在预设名单里的由新版预设顶替（刷新即拿到更新），
  // 已下线的旧预设（如旧版「小柔」）随之从库里消失。
  // 用户自己编辑另存过的同名卡 savedAt 是真实时间戳，不受影响。
  const userStored = stored.filter((p) => p.savedAt !== PRESET_SAVED_AT)
  const storedNames = new Set(userStored.map((p) => p.name))
  return [
    ...PRESET_GIRLFRIEND_PERSONAS.filter(
      (p) => !dismissedSet.has(p.name) && !storedNames.has(p.name),
    ),
    ...userStored,
  ]
}
/** 旧数据里内置角色可能还带着已过期的公网头像 → 换回该预设自己的站内头像 */
export function fixPresetAvatarUrls(
  list: GirlfriendPersona[],
): GirlfriendPersona[] {
  return list.map((p) => {
    const preset = PRESET_GIRLFRIEND_PERSONAS.find((x) => x.name === p.name)
    return preset &&
      p.avatarUrl &&
      !p.avatarUrl.startsWith("/") &&
      !p.avatarUrl.startsWith("data:")
      ? { ...p, avatarUrl: preset.avatarUrl }
      : p
  })
}
export const PRESET_PERSONA_NAMES = new Set(
  PRESET_GIRLFRIEND_PERSONAS.map((p) => p.name),
)

/**
 * 预设名单版本：名单内容变更（如本次换装「小柔seeu」）时 +1。
 * 版本不一致 → 存量「已删内置角色」名单整体作废，新预设保证送达每个人；
 * 用户在新版本下重新删除的，照常记录、不再复活。
 */
export const PRESET_LIST_VERSION = 2

/** 读「已删内置角色」名单：偏好记录于旧版预设名单时返回空（让新版预设重新注入） */
export function pruneDismissedPresetNames(
  raw: unknown,
  listV?: number,
): string[] {
  if (listV !== PRESET_LIST_VERSION) return []
  return Array.isArray(raw)
    ? raw.filter((n): n is string => typeof n === "string")
    : []
}

/** 管理页「用她开聊」→ Home 的一次性交接键（sessionStorage，读后即焚） */
export const PERSONA_PENDING_CHAT_KEY = "vibex-persona-pending-chat"

/** 认识天数：第一次聊天（没有则按保存日）到今天 */
export function daysSince(ts: number): number {
  const dayMs = 24 * 60 * 60 * 1000
  const today = new Date()
  const d = new Date(ts)
  return (
    Math.floor(
      (new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
      ).getTime() -
        new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
        dayMs,
    ) + 1
  )
}

/** 相对日期文案：今天 / 昨天 / N天前 / 具体日期 */
export function friendlyDay(ts: number): string {
  const now = new Date()
  const d = new Date(ts)
  const dayMs = 24 * 60 * 60 * 1000
  const diffDays = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      dayMs,
  )
  if (diffDays <= 0) return "今天"
  if (diffDays === 1) return "昨天"
  if (diffDays < 7) return `${diffDays}天前`
  return d.toLocaleDateString("zh-CN")
}

function personaToJsonRecord(persona: GirlfriendPersona) {
  return {
    name: persona.name,
    basic: persona.basic,
    ...(persona.detail ? { detail: persona.detail } : {}),
    ...(persona.example ? { example: persona.example } : {}),
    ...(persona.avatarUrl ? { avatar: persona.avatarUrl } : {}),
    ...(persona.refImageUrl ? { refImage: persona.refImageUrl } : {}),
    ...(persona.voiceIdentity?.voiceId
      ? { voiceId: persona.voiceIdentity.voiceId }
      : {}),
    ...(persona.voiceIdentity?.toneNote
      ? { toneNote: persona.voiceIdentity.toneNote }
      : {}),
    ...(persona.voiceIdentity?.engine
      ? { engine: persona.voiceIdentity.engine }
      : {}),
    // 世界书按酒馆 spec v2 的 character_book 形态导出：本站与酒馆互相都能读
    ...(persona.worldBook?.entries?.length
      ? { character_book: worldBookToCharacterBook(persona.worldBook) }
      : {}),
    // 周围人物（NPC）原样带出，导回本站或给其它工具都认
    ...(persona.npcs?.length ? { npcs: persona.npcs } : {}),
    // 性别随卡导出（女/男），导回本站或第三方工具都能读到
    ...(persona.gender ? { gender: persona.gender } : {}),
  }
}

function downloadJson(content: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(content, null, 2)], {
    type: "application/json",
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 把角色定义导出成 .json 文件（和「JSON 导入」互为往返） */
export function downloadPersonaJson(persona: GirlfriendPersona) {
  downloadJson(
    personaToJsonRecord(persona),
    `${persona.name.trim() || "角色"}.json`,
  )
}

/** 整库备份：导出所有角色为一个 JSON 数组文件 */
export function downloadPersonaLibraryJson(personas: GirlfriendPersona[]) {
  const d = new Date()
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  downloadJson(personas.map(personaToJsonRecord), `角色库-${stamp}.json`)
}

/** 兼容中英文键名的 JSON 角色定义解析 */
function pickKey(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of Object.keys(obj)) {
    if (keys.includes(key.toLowerCase().replace(/\s+/g, ""))) {
      const v = obj[key]
      if (typeof v === "string" && v.trim()) return v.trim()
    }
  }
  return ""
}

/**
 * 酒馆角色卡（SillyTavern chara_card_v1/v2）：v2 正文藏在 data 层里，
 * 把 data 拍平合并到顶层再走统一解析（原有键保留，data 优先）。
 */
function unwrapTavernCard(obj: Record<string, unknown>): Record<string, unknown> {
  const data = obj.data
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return { ...obj, ...(data as Record<string, unknown>) }
  }
  return obj
}

function joinParts(...parts: Array<string | undefined>): string {
  return parts
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean)
    .join("\n")
}

/** 第三方角色卡的性别值 → 本站性别；认不出返回 undefined（默认按女性处理） */
function parseGenderValue(raw: string): PersonaGender | undefined {
  const v = raw.trim().toLowerCase()
  if (!v) return undefined
  // 先判女（"female" 内含 "male" 子串，顺序不能反）
  if (/female|^f$|女|她|woman|girl|lady/.test(v)) return "female"
  if (/male|^m$|男|他|man|boy/.test(v)) return "male"
  return undefined
}

function parsePersonaFromObject(
  objRaw: Record<string, unknown>,
): GirlfriendPersona | null {
  const obj = unwrapTavernCard(objRaw)
  const name = pickKey(obj, ["name", "角色名", "姓名", "名字", "charname"])
  // 酒馆角色卡字段：description=基础设定，personality/scenario 并入详情，
  // mes_example=聊天示例，first_mes=开场白（并进示例帮她找语感）
  const tavernDesc = pickKey(obj, [
    "description",
    "desc",
    "description_zh",
    "角色描述",
    "人物描述",
    "简介",
  ])
  const personality = pickKey(obj, [
    "personality",
    "性格",
    "性格特点",
    "characterpersonality",
  ])
  const scenario = pickKey(obj, ["scenario", "场景", "背景设定"])
  const firstMes = pickKey(obj, [
    "first_mes",
    "firstmes",
    "firstmessage",
    "开场白",
    "招呼语",
  ])
  const mesExample = pickKey(obj, ["mes_example", "mesexample", "messageexample"])
  const basic =
    pickKey(obj, ["basic", "basics", "基础设定", "设定", "charactersetting"]) ||
    tavernDesc ||
    personality
  const detail = joinParts(
    pickKey(obj, [
      "detail",
      "details",
      "角色details",
      "角色详情",
      "详情",
    ]),
    personality && personality !== basic ? personality : "",
    scenario,
  )
  const example = joinParts(
    pickKey(obj, [
      "example",
      "examples",
      "chatexample",
      "聊天示例",
      "示例",
    ]),
    mesExample,
    firstMes ? `她的开场白：${firstMes}` : "",
  )
  const avatarRaw = (() => {
    const picked = pickKey(obj, [
      "avatar",
      "avatarurl",
      "url",
      "头像",
      "photo",
    ])
    if (picked) return picked
    // 酒馆卡 v3 的 assets 清单：icon/主图的 data URI 内嵌头像，卡面没给 avatar 时用它
    if (Array.isArray(obj.assets)) {
      const hit = (obj.assets as unknown[]).find((a) => {
        if (!a || typeof a !== "object") return false
        const x = a as Record<string, unknown>
        return (
          (x.type === "icon" || x.type === "image") &&
          typeof x.uri === "string" &&
          x.uri.startsWith("data:image/")
        )
      }) as Record<string, unknown> | undefined
      if (hit) return String(hit.uri)
    }
    return ""
  })()
  const voiceId = pickKey(obj, ["voiceid", "音色", "voice"])
  const toneNote = pickKey(obj, ["tonenote", "气质", "语音气质", "语气"])
  const engine = pickKey(obj, ["engine", "引擎"])
  // 第三方角色卡的性别：认常见键（gender / char_gender / 角色性别 / 性别 / sex），
  // 值能认出就映射 female/male，认不出留空（默认女性）
  const gender = parseGenderValue(
    pickKey(obj, [
      "gender",
      "char_gender",
      "chargender",
      "角色性别",
      "性别",
      "sex",
    ]),
  )
  const refImageRaw = pickKey(obj, ["refimage", "refimageurl", "参考图", "返图参考图"])
  // 世界书：酒馆卡内嵌的 character_book / 本站导出的 worldBook 都在这一步接住
  const worldBook = parseWorldBookFromAny(obj)
  // 周围人物（NPC）：非标准字段，各家制卡工具写法不一——认出来就一起带入，
  // 卡里没有就留空（字符串 / 数组 / 名字→描述映射都吃，见 sanitizeNpcList）
  const npcRaw = (() => {
    const wanted = new Set([
      "npc",
      "npcs",
      "npclist",
      "npc设定",
      "othercharacters",
      "配角",
      "其他角色",
      "其它角色",
      "周围人物",
      "周边人物",
      "关系网",
    ])
    for (const k of Object.keys(obj)) {
      const norm = k.toLowerCase().replace(/[\s_]/g, "")
      if (!wanted.has(norm)) continue
      const v = obj[k]
      if (typeof v === "string" ? v.trim() : !!v) return v
    }
    return undefined
  })()
  const npcs = sanitizeNpcList(npcRaw)
  if (!basic) return null
  return {
    name: name.slice(0, 20),
    basic: basic.slice(0, 20000),
    detail: detail ? detail.slice(0, 20000) : undefined,
    example: example ? example.slice(0, 8000) : undefined,
    // 站内 / 路径与 data:image 持久头像都放行（只认 http(s) 会把小柔这类站内头像丢掉）
    avatarUrl:
      /^(https?:\/\/|\/|data:image\/)/.test(avatarRaw) ? avatarRaw : undefined,
    refImageUrl:
      /^(https?:\/\/|\/)/.test(refImageRaw)
        ? toPermanentRhUrl(refImageRaw)
        : undefined,
    worldBook,
    npcs,
    gender,
    voiceId: voiceId ? voiceId.slice(0, 64) : undefined,
    toneNote: toneNote ? toneNote.slice(0, 100) : undefined,
    engine:
      engine === "speech-02-turbo" || engine === "speech-2.8-turbo"
        ? engine
        : undefined,
  } as unknown as GirlfriendPersona
}

/** 解析成对象前先把拍平的 voiceId/toneNote 归进 voiceIdentity */
export function normalizeVoiceIdentity(persona: GirlfriendPersona): GirlfriendPersona {
  const flat = persona as GirlfriendPersona & {
    voiceId?: string
    toneNote?: string
    engine?: CloneEngineSlug
  }
  if (!flat.voiceId && !flat.toneNote) return persona
  const merged: PersonaVoiceIdentity = {
    voiceId: persona.voiceIdentity?.voiceId ?? flat.voiceId,
    toneNote: persona.voiceIdentity?.toneNote ?? flat.toneNote,
    engine: persona.voiceIdentity?.engine ?? flat.engine,
  }
  const { voiceId, toneNote, engine, ...rest } = flat
  void voiceId
  void toneNote
  void engine
  return { ...rest, voiceIdentity: merged }
}

export function parsePersonaJson(
  text: string,
): { persona?: GirlfriendPersona; error?: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: "JSON 格式不对，检查一下括号和引号再导入" }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { error: "请导入一个 JSON 对象，例如 {\"角色名\": \"…\", \"基础设定\": \"…\"}" }
  }
  const persona = parsePersonaFromObject(data as Record<string, unknown>)
  if (!persona) {
    if (parseWorldBookFromAny(data)) {
      return {
        error: "这个 JSON 是一本独立的世界书，里面没有角色设定本体",
      }
    }
    return {
      error:
        "这个 JSON 里没读到角色设定——支持本站导出的角色卡和酒馆角色卡（SillyTavern），检查文件是不是角色卡本体",
    }
  }
  return { persona: normalizeVoiceIdentity(persona) }
}

/** zlib(deflate) 解压：zTXt / 压缩 iTXt 角色卡块用；环境不支持时返回 null 静默降级 */
async function inflateZlibBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    if (typeof DecompressionStream === "undefined") return null
    // slice() 拷出独立 buffer：subarray 共享底层缓冲，直接给 Blob 会带上整段图片数据
    const stream = new Blob([bytes.slice()]).stream().pipeThrough(
      new DecompressionStream("deflate"),
    )
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

/** raw inflate：charx 的 ZIP 内 deflate 压缩条目用（不带 zlib 头） */
async function inflateRawBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    if (typeof DecompressionStream === "undefined") return null
    const stream = new Blob([bytes.slice()]).stream().pipeThrough(
      new DecompressionStream("deflate-raw"),
    )
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

/** charx（角色卡 V3 扩展数据）= base64 的 ZIP：找出第一个 .json 条目解出正文 */
async function extractJsonFromZipBytes(
  bytes: Uint8Array,
): Promise<string | null> {
  const decoder = new TextDecoder("utf-8", { fatal: false })
  let off = 0
  while (off + 30 <= bytes.length) {
    // ZIP 本地文件头 PK\x03\x04
    if (
      bytes[off] !== 0x50 ||
      bytes[off + 1] !== 0x4b ||
      bytes[off + 2] !== 0x03 ||
      bytes[off + 3] !== 0x04
    ) {
      off += 1
      continue
    }
    const method = bytes[off + 8] | (bytes[off + 9] << 8)
    const compSize =
      ((bytes[off + 18] |
        (bytes[off + 19] << 8) |
        (bytes[off + 20] << 16) |
        (bytes[off + 21] << 24)) >>>
        0)
    const nameLen = bytes[off + 26] | (bytes[off + 27] << 8)
    const extraLen = bytes[off + 28] | (bytes[off + 29] << 8)
    const dataStart = off + 30 + nameLen + extraLen
    if (dataStart > bytes.length) break
    const name = decoder.decode(bytes.subarray(off + 30, off + 30 + nameLen))
    if (/\.json$/i.test(name)) {
      let raw: Uint8Array | null = null
      if (method === 0 && compSize) {
        raw = bytes.subarray(dataStart, dataStart + compSize)
      } else if (method === 8) {
        raw = await inflateRawBytes(
          bytes.subarray(
            dataStart,
            compSize ? dataStart + compSize : bytes.length,
          ),
        )
      }
      if (raw?.length) {
        const text = decoder.decode(raw).trim()
        if (text.startsWith("{")) return text
      }
    }
    // 长度字段为 0 = 用了数据描述符，无法定位下一条目：到此为止
    if (!compSize) break
    off = dataStart + compSize
  }
  return null
}

/** 末路兜底：块结构被工具改坏/二次封装时，全文件直搜 chara/ccv3 关键词后的长 base64 */
function scanRawBase64Card(buf: Uint8Array): string | null {
  try {
    const latin = new TextDecoder("utf-8", { fatal: false }).decode(buf)
    for (const kw of ["ccv3", "chara"]) {
      let from = 0
      for (;;) {
        const at = latin.indexOf(kw, from)
        if (at < 0) break
        from = at + kw.length
        // 关键词后跳过至多 4 个分隔字符（\0、: 等），收集连续 base64 字符段
        let i = at + kw.length
        let skips = 0
        while (
          i < latin.length &&
          skips < 4 &&
          !/[A-Za-z0-9+/=]/.test(latin[i])
        ) {
          i += 1
          skips += 1
        }
        let j = i
        while (j < latin.length && /[A-Za-z0-9+/=]/.test(latin[j])) j += 1
        if (j - i < 200) continue
        const seg = latin.slice(i, j)
        const b64 = seg.slice(0, Math.floor(seg.length / 4) * 4)
        try {
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
          const text = new TextDecoder("utf-8", { fatal: false })
            .decode(bytes)
            .trim()
          if (text.startsWith("{") && /"(name|data)"/.test(text)) return text
        } catch {
          /* 这处不是卡数据，继续找下一处 */
        }
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

/**
 * 酒馆角色卡最常见的形态是 PNG 图片：角色 JSON 以 base64 藏在 PNG 的
 * 文本块（关键词 chara / ccv3 / cnchara，V3 扩展数据在 charx）里。
 * 块形态有三种：tEXt（明文）、iTXt（可压缩）、zTXt（必然压缩）——
 * 压缩的统一解压后再按 base64 解。
 * ⚠️ 必须全量扫描块直到文件尾：SillyTavern 官方导出器把 chara 块插在
 * 图像数据（IDAT）之后、IEND 之前——「遇 IDAT 就停」的旧实现永远读不到
 * ST 自己导出的卡（用户实卡导入失败的根因）。抠不出返回 null（就当普通图片处理）。
 */
export async function extractTavernCardJson(
  file: File,
): Promise<string | null> {
  try {
    const buf = new Uint8Array(await file.arrayBuffer())
    if (buf.length < 16 || buf[0] !== 0x89 || buf[1] !== 0x50) return null
    const decoder = new TextDecoder("utf-8", { fatal: false })
    let charxJson: string | null = null
    let off = 8
    while (off + 8 <= buf.length) {
      const len =
        ((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0
      const type = decoder.decode(buf.subarray(off + 4, off + 8))
      const dataStart = off + 8
      if (len > buf.length - dataStart - 4) break
      if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
        let i = dataStart
        while (i < dataStart + len && buf[i] !== 0) i += 1
        const keyword = decoder.decode(buf.subarray(dataStart, i))
        if (
          keyword === "chara" ||
          keyword === "ccv3" ||
          keyword === "cnchara" ||
          keyword === "charx"
        ) {
          // 先按块类型取出「值」的字节
          let valBytes: Uint8Array | null
          if (type === "zTXt") {
            // keyword\0 + 压缩方法(1 字节, 0=deflate) + 压缩数据
            valBytes = await inflateZlibBytes(buf.subarray(i + 2, dataStart + len))
          } else if (type === "iTXt") {
            // keyword\0 + 压缩标志 + 压缩方法 + 语言标签\0 + 翻译关键词\0 + 文本
            const compressed = buf[i + 1] === 1
            let j = i + 3
            while (j < dataStart + len && buf[j] !== 0) j += 1
            j += 1
            while (j < dataStart + len && buf[j] !== 0) j += 1
            valBytes = buf.subarray(j + 1, dataStart + len)
            if (compressed) valBytes = await inflateZlibBytes(valBytes)
          } else {
            valBytes = buf.subarray(i + 1, dataStart + len)
          }
          if (valBytes?.length) {
            if (keyword === "charx") {
              // charx = base64 的 ZIP（card.json + 素材）：只作兜底，
              // 普通 chara/ccv3 块优先级更高（找到就直接返回）
              if (!charxJson) {
                try {
                  const b64 = decoder.decode(valBytes).replace(/\s/g, "")
                  const zip = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
                  charxJson = await extractJsonFromZipBytes(zip)
                } catch {
                  /* charx 解不开不阻塞其它块 */
                }
              }
            } else {
              const b64 = decoder.decode(valBytes).replace(/\s/g, "")
              try {
                const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
                const json = decoder.decode(bytes)
                if (json.trim().startsWith("{")) return json
              } catch {
                /* 这个块坏了，继续扫后面的块 */
              }
            }
          }
        }
      }
      off = dataStart + len + 4
    }
    if (charxJson) return charxJson
    // 规范块结构里没找到：可能被工具二次封装/改坏，直搜原始字节兜底
    return scanRawBase64Card(buf)
  } catch {
    return null
  }
}

/** 文件 → 角色 JSON 文本：.json 直接读文本；酒馆 PNG 卡从图片里抠 */
export async function readPersonaFileText(file: File): Promise<string | null> {
  if (/\.png$/i.test(file.name) || file.type === "image/png") {
    return (await extractTavernCardJson(file)) ?? null
  }
  try {
    return await file.text()
  } catch {
    return null
  }
}

/** 兼容「单角色对象」和「角色库数组」两种文件形态 */
export function parsePersonaLibrary(
  text: string,
): { personas?: GirlfriendPersona[]; error?: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: "JSON 格式不对，检查一下括号和引号再导入" }
  }
  if (Array.isArray(data)) {
    const personas = data
      .filter(
        (item): item is Record<string, unknown> =>
          !!item && typeof item === "object",
      )
      .map((item) => parsePersonaFromObject(item))
      .filter((p): p is GirlfriendPersona => !!p)
      .map(normalizeVoiceIdentity)
    if (!personas.length) {
      return {
        error:
          "数组里没读到任何角色设定（支持本站角色库备份和酒馆角色卡数组）",
      }
    }
    return { personas }
  }
  if (data && typeof data === "object") {
    const persona = parsePersonaFromObject(data as Record<string, unknown>)
    if (!persona) {
      if (parseWorldBookFromAny(data)) {
        return {
          error:
            "这是一本独立的世界书（没有角色设定本体），不能单独入库——请先点角色的「编辑」，在「JSON 导入」页签粘贴后选「解析并填入表单」，把它挂到角色上",
        }
      }
      return {
        error:
          "这个 JSON 里没读到角色设定——支持本站导出的角色卡和酒馆角色卡（SillyTavern），检查文件是不是角色卡本体",
      }
    }
    return { personas: [normalizeVoiceIdentity(persona)] }
  }
  return { error: "请导入角色 JSON 对象，或整库备份的 JSON 数组" }
}

/**
 * 头像持久化：把图片源（File 或 data:http 图链）压到 ≤384px 的 data:image（站内永久保存）。
 * uploadAigcMedia 返回的是带过期签名的外链，直接存库迟早破图；
 * 压缩后的 data URL 随 UserPrefs 本地+云同步，永不过期。
 */
async function compressAvatarFromRawUrl(rawUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error("图片解析失败"))
    el.src = rawUrl
  })
  const max = 384
  const w0 = img.naturalWidth || max
  const h0 = img.naturalHeight || max
  const scale = Math.min(1, max / Math.max(w0, h0))
  const w = Math.max(1, Math.round(w0 * scale))
  const h = Math.max(1, Math.round(h0 * scale))
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) return rawUrl
  ctx.drawImage(img, 0, 0, w, h)
  const out = canvas.toDataURL("image/webp", 0.82)
  return out.startsWith("data:image") ? out : rawUrl
}

export async function fileToPersistentAvatarDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("图片读取失败"))
    reader.readAsDataURL(file)
  })
  return compressAvatarFromRawUrl(rawUrl)
}

/**
 * 卡内自带的大体积 data:image 头像（酒馆 v3 assets 常见整张 PNG base64）
 * 统一压成 ≤384px 小图——不压会把 prefs 存档和云端记录撑爆。
 * 已经够小的直接原样用；压缩失败也原样返回不阻塞导入。
 */
export async function shrinkAvatarDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl.startsWith("data:image")) return dataUrl
  if (dataUrl.length <= 200_000) return dataUrl
  try {
    return await compressAvatarFromRawUrl(dataUrl)
  } catch {
    return dataUrl
  }
}
