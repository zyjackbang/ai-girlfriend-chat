import { strFromU8, strToU8, unzipSync, zipSync } from "fflate"

export type SkillPackKind = "minimax-h3-skill" | "minimax-chat-skill"

export type SkillPackFile = {
  /** 相对路径，统一用 /，例如 SKILL.md、references/base-en.txt */
  path: string
  content: string
}

export type SkillPackage = {
  version: 1
  kind: SkillPackKind
  skillName: string
  description?: string
  language?: "zh" | "en"
  /** 完整文件夹内容；至少含 SKILL.md */
  files: SkillPackFile[]
  /** Claude Skill 目录名（小写-连字符 slug）；导出压缩包时优先使用 */
  slug?: string
  exportedAt?: number
}

const TEXT_EXTS = new Set([
  ".md",
  ".txt",
  ".json",
  ".yaml",
  ".yml",
  ".csv",
  ".tsv",
  ".xml",
  ".html",
  ".htm",
  ".js",
  ".ts",
  ".tsx",
  ".jsx",
  ".css",
  ".scss",
  ".less",
  ".toml",
  ".ini",
  ".conf",
  ".prompt",
  ".system",
])

const SKIP_PATH_PARTS = new Set([
  ".git",
  "node_modules",
  ".ds_store",
  "__macosx",
  ".idea",
  ".vscode",
])

export function normalizeSkillPath(path: string): string {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/\/{2,}/g, "/")
    .trim()
}

function extname(path: string): string {
  const base = path.split("/").pop() || path
  const i = base.lastIndexOf(".")
  return i >= 0 ? base.slice(i).toLowerCase() : ""
}

function basename(path: string): string {
  const parts = normalizeSkillPath(path).split("/").filter(Boolean)
  return parts[parts.length - 1] || ""
}

function dirname(path: string): string {
  const parts = normalizeSkillPath(path).split("/").filter(Boolean)
  parts.pop()
  return parts.join("/")
}

function shouldSkipPath(path: string): boolean {
  const norm = normalizeSkillPath(path)
  if (!norm) return true
  if (norm.endsWith("/")) return true
  const parts = norm.toLowerCase().split("/")
  if (parts.some((p) => SKIP_PATH_PARTS.has(p))) return true
  const base = parts[parts.length - 1] || ""
  if (base.startsWith("._")) return true
  return false
}

function isProbablyTextFile(path: string): boolean {
  const ext = extname(path)
  if (!ext) return true
  if (TEXT_EXTS.has(ext)) return true
  // SKILL 无扩展名时也收
  return basename(path).toUpperCase() === "SKILL"
}

function stripBom(text: string): string {
  return text.replace(/^﻿/, "")
}

export function parseFrontMatter(raw: string): {
  meta: Record<string, string>
  body: string
} {
  const text = stripBom(raw).replace(/\r\n/g, "\n")
  if (!text.startsWith("---")) return { meta: {}, body: text.trim() }
  const end = text.indexOf("\n---", 3)
  if (end < 0) return { meta: {}, body: text.trim() }
  const fm = text.slice(3, end).trim()
  const body = text.slice(end + 4).replace(/^\n+/, "")
  const meta: Record<string, string> = {}
  for (const line of fm.split("\n")) {
    const m = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.+)\s*$/)
    if (!m) continue
    meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, "")
  }
  return { meta, body: body.trim() }
}

function findSkillMdPath(paths: string[]): string | null {
  const norms = paths.map(normalizeSkillPath)
  const exact = norms.find((p) => basename(p).toLowerCase() === "skill.md")
  if (exact) {
    // 优先更浅层
    const candidates = norms.filter((p) => basename(p).toLowerCase() === "skill.md")
    candidates.sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
    return candidates[0] || exact
  }
  return null
}

/** 把任意相对路径列表对齐到含 SKILL.md 的根目录 */
export function rebaseSkillFiles(
  files: SkillPackFile[],
): { root: string; files: SkillPackFile[] } {
  const skillPath = findSkillMdPath(files.map((f) => f.path))
  if (!skillPath) {
    throw new Error("技能包里没有找到 SKILL.md，请选择包含 SKILL.md 的整个文件夹")
  }
  const root = dirname(skillPath)
  const rebased = files
    .map((f) => {
      const p = normalizeSkillPath(f.path)
      const nextPath =
        root && (p === root || p.startsWith(`${root}/`))
          ? p === root
            ? ""
            : p.slice(root.length + 1)
          : p
      return { path: nextPath, content: f.content }
    })
    .filter((f) => f.path && !shouldSkipPath(f.path))
    .sort((a, b) => a.path.localeCompare(b.path))

  // 去重：同路径保留更长内容
  const map = new Map<string, string>()
  for (const f of rebased) {
    const prev = map.get(f.path)
    if (!prev || f.content.length >= prev.length) map.set(f.path, f.content)
  }
  return {
    root,
    files: [...map.entries()].map(([path, content]) => ({ path, content })),
  }
}

export function getSkillMdContent(files: SkillPackFile[]): string {
  const hit = files.find((f) => basename(f.path).toLowerCase() === "skill.md")
  if (!hit?.content?.trim()) throw new Error("SKILL.md 是空的")
  return stripBom(hit.content)
}

export function readSkillPackageMeta(files: SkillPackFile[]): {
  skillName: string
  description: string
  language?: "zh" | "en"
} {
  const raw = getSkillMdContent(files)
  const { meta, body } = parseFrontMatter(raw)
  const titleMatch = body.match(/^#\s+(.+)\s*$/m)
  const skillName =
    meta.name ||
    meta.skillname ||
    meta.title ||
    (titleMatch?.[1] || "").trim() ||
    "自定义技能"
  const description = meta.description || ""
  let language: "zh" | "en" | undefined
  if (meta.language || meta.lang) {
    language = String(meta.language || meta.lang)
      .toLowerCase()
      .startsWith("en")
      ? "en"
      : "zh"
  }
  return { skillName, description, language }
}

/** 把整包拼成可注入 system 的规则正文 */
export function composeSkillPackageRules(pack: SkillPackage): string {
  const files = pack.files || []
  const skillRaw = getSkillMdContent(files)
  const { body: skillBody } = parseFrontMatter(skillRaw)
  const others = files
    .filter((f) => basename(f.path).toLowerCase() !== "skill.md")
    .filter((f) => f.content?.trim())
    .sort((a, b) => a.path.localeCompare(b.path))

  const chunks: string[] = []
  chunks.push(skillBody.trim() || stripBom(skillRaw).trim())

  if (others.length) {
    chunks.push("")
    chunks.push("======== 技能包附属文件（请完整遵守） ========")
    for (const f of others) {
      chunks.push("")
      chunks.push(`----- FILE: ${f.path} -----`)
      chunks.push(stripBom(f.content).trim())
    }
  }

  // 兼容：若用户上传的是「仅规则正文」单文件包，上面已足够
  const joined = chunks.join("\n").trim()
  if (!joined) throw new Error("技能包没有可用正文")
  return joined
}

export function createSkillPackage(opts: {
  kind: SkillPackKind
  skillName: string
  description?: string
  language?: "zh" | "en"
  files: SkillPackFile[]
}): SkillPackage {
  const { files } = rebaseSkillFiles(opts.files)
  const meta = readSkillPackageMeta(files)
  return {
    version: 1,
    kind: opts.kind,
    skillName: (opts.skillName || meta.skillName || "自定义技能").trim(),
    description: opts.description || meta.description || "",
    language: opts.language || meta.language,
    files,
    exportedAt: Date.now(),
  }
}

export function skillPackageFromPlainRules(opts: {
  kind: SkillPackKind
  skillName: string
  rules: string
  description?: string
  language?: "zh" | "en"
}): SkillPackage {
  const skillName = opts.skillName.trim() || "自定义技能"
  const desc = opts.description?.trim() || ""
  const skillMd = `---
name: ${skillName}${desc ? `\ndescription: ${desc}` : ""}${
    opts.language ? `\nlanguage: ${opts.language}` : ""
  }
---

# ${skillName}

${opts.rules.trim()}
`
  return {
    version: 1,
    kind: opts.kind,
    skillName,
    description: desc,
    language: opts.language,
    files: [{ path: "SKILL.md", content: skillMd }],
    exportedAt: Date.now(),
  }
}

/** 转成 Claude Skill 目录/名字规范：小写字母数字 + 连字符 */
export function toSkillSlug(name: string, slugHint?: string): string {
  const clean = (s: string) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
  return clean(slugHint || "") || clean(name) || ""
}

function sanitizeFolderName(name: string): string {
  return (
    String(name || "")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .slice(0, 48) || "skill"
  )
}

type SkillRuleSection = { title: string; body: string }

/**
 * 把规则正文按顶层章节标记拆分：中文按「【标题】」独占一行，
 * 英文按「[TITLE]」独占一行。识别不到 2 个以上章节则不拆。
 */
function splitRulesIntoSections(rules: string): {
  intro: string
  sections: SkillRuleSection[]
} {
  const text = String(rules || "").replace(/\r\n/g, "\n").trim()
  const patterns = [/^【(.+?)】[ \t]*$/gm, /^\[([^\]\n]{2,80})\][ \t]*$/gm]
  for (const re of patterns) {
    const markers: { title: string; index: number; end: number }[] = []
    let m: RegExpExecArray | null
    re.lastIndex = 0
    while ((m = re.exec(text))) {
      markers.push({ title: m[1].trim(), index: m.index, end: m.index + m[0].length })
    }
    if (markers.length >= 2) {
      const intro = text.slice(0, markers[0].index).trim()
      const sections = markers.map((mk, i) => {
        const next = markers[i + 1]
        return {
          title: mk.title,
          body: text.slice(mk.end, next ? next.index : text.length).trim(),
        }
      })
      return { intro, sections }
    }
  }
  return { intro: "", sections: [] }
}

/**
 * 把一份「纯规则」打包成 Claude Skill 标准文件夹结构：
 *   <slug>/SKILL.md           —— frontmatter(name/description) + 使用说明 + references 索引
 *   <slug>/references/*.md    —— 规则正文按章节拆分的完整内容
 * 导入回本应用时 composeSkillPackageRules 会按索引顺序拼回全文，行为等价。
 */
export function buildClaudeSkillExportPackage(opts: {
  kind: SkillPackKind
  skillName: string
  rules: string
  description?: string
  language?: "zh" | "en"
  slugHint?: string
}): SkillPackage {
  const rules = String(opts.rules || "").trim()
  if (!rules) throw new Error("规则是空的，无法导出")
  const skillName = opts.skillName.trim() || "自定义技能"
  const desc = opts.description?.trim() || ""
  const zh = (opts.language || "zh") !== "en"
  const slug = toSkillSlug(skillName, opts.slugHint) || "skill"

  const { intro, sections } = splitRulesIntoSections(rules)
  const files: SkillPackFile[] = []
  const index: { path: string; title: string }[] = []

  if (sections.length >= 2) {
    sections.forEach((s, i) => {
      const part = toSkillSlug(s.title)
      const path = `references/${String(i + 1).padStart(2, "0")}${part ? `-${part}` : ""}.md`
      files.push({ path, content: `# ${s.title}\n\n${s.body}\n` })
      index.push({ path, title: s.title })
    })
  } else {
    files.push({
      path: "references/rules.md",
      content: `# ${zh ? "完整规则全文" : "Full rules"}\n\n${rules}\n`,
    })
    index.push({
      path: "references/rules.md",
      title: zh ? "完整规则全文" : "Full rules",
    })
  }

  const skillMd = `---
name: ${slug}
description: ${desc || skillName}${opts.language ? `\nlanguage: ${opts.language}` : ""}
---

# ${skillName}

${(intro || desc || (zh ? `执行本技能时，严格按 references/ 中的规则输出。` : `Follow the rules in references/ exactly.`)).trim()}

${
  zh
    ? `## 用法

执行本技能时，按下方索引顺序完整阅读 \`references/\` 下所有规则文件，并逐条遵守。字段名、标签、时间码与结构符号一律以 references 原文为准，禁止简化、改写或省略。

## 规则文件索引

${index.map((it, i) => `${i + 1}. \`${it.path}\` —— ${it.title}`).join("\n")}
`
    : `## Usage

When applying this skill, read every file under \`references/\` in the order listed below and follow it exactly. Field names, tags, timecodes and structural symbols must match the reference text verbatim — never simplify, rewrite, or omit them.

## Reference index

${index.map((it, i) => `${i + 1}. \`${it.path}\` — ${it.title}`).join("\n")}
`}
`

  files.push({ path: "SKILL.md", content: skillMd })
  files.sort((a, b) => {
    if (a.path === "SKILL.md") return b.path === "SKILL.md" ? 0 : -1
    if (b.path === "SKILL.md") return 1
    return a.path.localeCompare(b.path)
  })

  return {
    version: 1,
    kind: opts.kind,
    skillName,
    description: desc,
    language: opts.language,
    files,
    slug,
    exportedAt: Date.now(),
  }
}

export function isSkillPackage(value: unknown): value is SkillPackage {
  if (!value || typeof value !== "object") return false
  const o = value as Record<string, unknown>
  if (o.version !== 1) return false
  if (typeof o.skillName !== "string") return false
  if (!Array.isArray(o.files)) return false
  return o.files.every(
    (f) =>
      f &&
      typeof f === "object" &&
      typeof (f as SkillPackFile).path === "string" &&
      typeof (f as SkillPackFile).content === "string",
  )
}

/** 兼容旧版单字符串技能 → 技能包 */
export function migrateLegacySkillToPackage(opts: {
  kind: SkillPackKind
  skillName?: string
  rules?: string
  language?: "zh" | "en"
  pack?: unknown
}): SkillPackage | null {
  if (isSkillPackage(opts.pack) && opts.pack.files.length > 0) {
    const files = rebaseSkillFiles(opts.pack.files).files
    return {
      ...opts.pack,
      kind: opts.kind,
      skillName: opts.pack.skillName || opts.skillName || "自定义技能",
      language: opts.pack.language || opts.language,
      files,
    }
  }
  const rules = (opts.rules || "").trim()
  if (!rules) return null
  return skillPackageFromPlainRules({
    kind: opts.kind,
    skillName: opts.skillName || "自定义技能",
    rules,
    language: opts.language,
  })
}

async function readFileAsText(file: File): Promise<string> {
  return stripBom(await file.text())
}

async function readZipAsFiles(file: File): Promise<SkillPackFile[]> {
  const buf = new Uint8Array(await file.arrayBuffer())
  let unzipped: Record<string, Uint8Array>
  try {
    unzipped = unzipSync(buf)
  } catch {
    throw new Error("ZIP 技能包无法解压，请确认是标准 zip 文件夹")
  }
  const files: SkillPackFile[] = []
  for (const [rawPath, data] of Object.entries(unzipped)) {
    const path = normalizeSkillPath(rawPath)
    if (shouldSkipPath(path)) continue
    if (!isProbablyTextFile(path)) continue
    // 跳过明显二进制
    if (data.byteLength > 1_500_000) continue
    try {
      const content = strFromU8(data)
      // 粗判二进制
      if (Array.from(content.slice(0, 4000)).some((ch) => ch.charCodeAt(0) === 0)) continue
      files.push({ path, content: stripBom(content) })
    } catch {
      /* skip binary */
    }
  }
  if (!files.length) throw new Error("ZIP 里没有可读的技能文本文件")
  return files
}

export async function parseSkillPackageFromFileList(
  fileList: FileList | File[],
  opts: {
    kind: SkillPackKind
    fallbackLanguage?: "zh" | "en"
    fallbackName?: string
  },
): Promise<SkillPackage> {
  const arr = Array.from(fileList || [])
  if (!arr.length) throw new Error("没有选择任何文件")

  // 单文件 zip
  if (arr.length === 1 && arr[0].name.toLowerCase().endsWith(".zip")) {
    const files = await readZipAsFiles(arr[0])
    const pack = createSkillPackage({
      kind: opts.kind,
      skillName: opts.fallbackName || "",
      language: opts.fallbackLanguage,
      files,
    })
    return pack
  }

  // 单文件旧格式 json/md/txt
  if (arr.length === 1) {
    const f = arr[0]
    const name = f.name || "skill.md"
    const lower = name.toLowerCase()
    const raw = await readFileAsText(f)

    if (lower.endsWith(".json")) {
      let data: unknown
      try {
        data = JSON.parse(raw)
      } catch {
        throw new Error("JSON 技能文件格式不正确")
      }
      if (isSkillPackage(data)) {
        return createSkillPackage({
          kind: opts.kind,
          skillName: data.skillName,
          description: data.description,
          language: data.language || opts.fallbackLanguage,
          files: data.files,
        })
      }
      if (data && typeof data === "object") {
        const obj = data as Record<string, unknown>
        // 旧导出：{ rules, skillName, language }
        const rules =
          (typeof obj.rules === "string" && obj.rules) ||
          (typeof obj.content === "string" && obj.content) ||
          (typeof obj.system === "string" && obj.system) ||
          (typeof obj.systemPrompt === "string" && obj.systemPrompt) ||
          ""
        if (rules.trim()) {
          const skillName =
            (typeof obj.skillName === "string" && obj.skillName) ||
            (typeof obj.name === "string" && obj.name) ||
            opts.fallbackName ||
            "自定义技能"
          const langRaw = String(obj.language || obj.lang || opts.fallbackLanguage || "zh")
          return skillPackageFromPlainRules({
            kind: opts.kind,
            skillName,
            rules,
            language: langRaw.startsWith("en") ? "en" : "zh",
          })
        }
        // { files: [...] }
        if (Array.isArray(obj.files)) {
          return createSkillPackage({
            kind: opts.kind,
            skillName:
              (typeof obj.skillName === "string" && obj.skillName) ||
              opts.fallbackName ||
              "",
            language: opts.fallbackLanguage,
            files: obj.files as SkillPackFile[],
          })
        }
      }
      throw new Error("无法识别的 JSON 技能格式")
    }

    // 单 md/txt：若文件名是 SKILL.md 当包入口；否则当纯规则
    if (basename(name).toLowerCase() === "skill.md") {
      return createSkillPackage({
        kind: opts.kind,
        skillName: opts.fallbackName || "",
        language: opts.fallbackLanguage,
        files: [{ path: "SKILL.md", content: raw }],
      })
    }

    // 纯文本规则
    const { meta, body } = parseFrontMatter(raw)
    const titleMatch = body.match(/^#\s+(.+)\s*$/m)
    const skillName =
      meta.name ||
      meta.skillname ||
      meta.title ||
      (titleMatch?.[1] || "").trim() ||
      name.replace(/\.[^.]+$/, "") ||
      opts.fallbackName ||
      "自定义技能"
    let language = opts.fallbackLanguage
    if (meta.language || meta.lang) {
      language = String(meta.language || meta.lang)
        .toLowerCase()
        .startsWith("en")
        ? "en"
        : "zh"
    }
    // 如果正文本身就是完整 skill 写法，仍包成 SKILL.md
    return skillPackageFromPlainRules({
      kind: opts.kind,
      skillName,
      rules: body || raw,
      description: meta.description,
      language,
    })
  }

  // 多文件 = 文件夹（webkitdirectory）
  const files: SkillPackFile[] = []
  for (const f of arr) {
    const rel =
      // webkitRelativePath: "folder/SKILL.md"
      normalizeSkillPath(
        (f as File & { webkitRelativePath?: string }).webkitRelativePath ||
          f.name,
      )
    if (shouldSkipPath(rel)) continue
    if (!isProbablyTextFile(rel)) continue
    if (f.size > 1_500_000) continue
    try {
      const content = await readFileAsText(f)
      if (Array.from(content.slice(0, 4000)).some((ch) => ch.charCodeAt(0) === 0)) continue
      files.push({ path: rel, content })
    } catch {
      /* skip */
    }
  }
  if (!files.length) throw new Error("文件夹里没有可读的技能文本文件")
  return createSkillPackage({
    kind: opts.kind,
    skillName: opts.fallbackName || "",
    language: opts.fallbackLanguage,
    files,
  })
}

export function buildSkillPackageZip(pack: SkillPackage): Uint8Array {
  // Claude Skill 目录规范优先小写 slug；中文等无法转 slug 时回退显示名
  const folder =
    toSkillSlug(pack.skillName || "", pack.slug) || sanitizeFolderName(pack.skillName || "")
  const records: Record<string, Uint8Array> = {}
  for (const f of pack.files) {
    const path = normalizeSkillPath(f.path)
    if (!path) continue
    records[`${folder}/${path}`] = strToU8(f.content)
  }
  if (!Object.keys(records).length) {
    throw new Error("技能包是空的，无法导出")
  }
  return zipSync(records, { level: 6 })
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.rel = "noopener"
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function downloadSkillPackageZip(pack: SkillPackage, filename?: string) {
  const zip = buildSkillPackageZip(pack)
  const safe =
    filename ||
    `${toSkillSlug(pack.skillName || "skill", pack.slug) || sanitizeFolderName(pack.skillName || "skill")}-skill.zip`
  const bytes = new Uint8Array(zip.byteLength)
  bytes.set(zip)
  downloadBlob(safe, new Blob([bytes.buffer], { type: "application/zip" }))
}

export function countSkillPackageFiles(pack: SkillPackage | null | undefined): number {
  return pack?.files?.length || 0
}

/** 技能库条目：永久保存的用户上传技能包，可切换 / 删除 */
export type SkillLibraryEntry = {
  /** 稳定 id，切换与删除用 */
  id: string
  pack: SkillPackage
  addedAt: number
}

function genSkillEntryId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID()
    }
  } catch {
    /* ignore */
  }
  return `skill-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function createSkillLibraryEntry(pack: SkillPackage): SkillLibraryEntry {
  return { id: genSkillEntryId(), pack, addedAt: Date.now() }
}

/** 校验/修复从本地或云端读回的技能库数据 */
export function normalizeSkillLibrary(raw: unknown): SkillLibraryEntry[] {
  if (!Array.isArray(raw)) return []
  const out: SkillLibraryEntry[] = []
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const e = item as Partial<SkillLibraryEntry>
    if (!isSkillPackage(e.pack) || !e.pack.files?.length) continue
    out.push({
      id: typeof e.id === "string" && e.id ? e.id : genSkillEntryId(),
      pack: e.pack,
      addedAt: typeof e.addedAt === "number" ? e.addedAt : Date.now(),
    })
  }
  return out
}
