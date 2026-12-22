import type { PersonaGender } from "@/lib/personas"

/**
 * 角色性别双模板的措辞中心：
 * - genderedWords：集中管理「她/他、女友/男友」等词对（主角性别 → 模板用词）
 * - charGenderRewrite：把内置模板文案从女性版整体改写成男性版。
 *   女性（或缺省）是 identity 原样返回——女性模板逐字零 diff 是硬红线，
 *   所以男性版不另写一套模板，而是在女性成稿上做「单遍精确替换」生成。
 */

export type GenderedWords = {
  /** 角色身份名词：女友 / 男友 */
  roleNoun: string
  /** 角色人称：她 / 他 */
  charPronoun: string
  /** 用户人称（跟着角色性别对举）：他 / 她 */
  userPronoun: string
  /** 用户身份名词：男友 / 女友 */
  userRoleNoun: string
}

export function genderedWords(gender?: PersonaGender): GenderedWords {
  const male = gender === "male"
  return {
    roleNoun: male ? "男友" : "女友",
    charPronoun: male ? "他" : "她",
    userPronoun: male ? "她" : "他",
    userRoleNoun: male ? "女友" : "男友",
  }
}

/**
 * 女性原文 → 男性版替换表。单遍正则替换（键按长度从长到短竞争），
 * 替换结果不会再被二次匹配——「能让她湿」整体命中后，里面的「她」不会再被换。
 * 「其他 / 他人」映射回自身，是为了让里面的「他」被整词吃掉、保护不换。
 */
const MALE_PHRASES: Record<string, string> = {
  // —— 复合词保护（先于单字人称命中，内容不变）——
  其他: "其他",
  他人: "他人",
  // —— 短语级（长键优先）——
  求不要拔出去: "求你别躲",
  能让她湿: "能让他硬",
  让她湿: "让他硬",
  已经湿了: "已经硬了",
  换条裙子给我看看: "换那套衣服给我看看",
  "夹腿、声音发软": "绷直、声音发哑",
  "湿、热、抖、夹、肿、流": "硬、烫、胀、抖、挺、射",
  "湿、夹": "硬、挺",
  身体曲线: "身体线条",
  曲线饱满: "肩背饱满",
  // —— 复数人称 ——
  她们: "他们",
  他们: "她们",
  // —— 身份名词（先长后短）——
  女朋友: "男朋友",
  男朋友: "女朋友",
  女友: "男友",
  男友: "女友",
  女生: "男生",
  女孩: "男孩",
  女性: "男性",
  闺蜜: "兄弟",
  // —— 身体与亲密措辞（女性版条款逐字保留在原文里，这里只生成男性对应版）——
  乳房: "胸膛",
  胸部: "胸膛",
  奶子: "胸肌",
  乳肉: "胸肌",
  双峰: "胸膛",
  乳尖: "乳首",
  乳头: "乳首",
  阴蒂: "龟头",
  小穴: "男根",
  花穴: "男根",
  嫩穴: "男根",
  穴口: "铃口",
  肉缝: "耻骨",
  花心: "囊袋",
  肉壁: "肠壁",
  阴道: "后庭",
  潮吹: "释放",
  抽插: "挺动",
  娇喘: "闷喘",
  发骚: "发情",
  骚话: "荤话",
  淫语: "荤语",
  下贱: "放荡",
  湿润: "胀硬",
  湿了: "硬了",
  夹腿: "并腿",
  // —— 单字人称（最后竞争）——
  她: "他",
  他: "她",
}

const MALE_RE = new RegExp(
  Object.keys(MALE_PHRASES)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "g",
)

/**
 * 把一段内置模板文案按角色性别改写：女性/缺省原样返回（零 diff 红线），
 * 男性走单遍替换（人称哨兵交换 + 精确短语表）。
 */
export function charGenderRewrite(text: string, gender?: PersonaGender): string {
  if (gender !== "male" || !text) return text
  return text.replace(MALE_RE, (m) => MALE_PHRASES[m])
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
