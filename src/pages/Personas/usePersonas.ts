import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  callAigcAndPoll,
  formatAigcFailureMessage,
  loadAigcHistory,
  resumeAigcJob,
  uploadAigcMedia,
} from "@/lib/aigc"
import { useCostConfirm } from "@/hooks/useCostConfirm"
import {
  BUILTIN_TTS_VOICE,
  BUILTIN_TTS_VOICE_LABEL,
  CLONE_FALLBACK_TTS_MODEL,
  CLONE_VOICE_ID,
  PERSONA_PENDING_CHAT_KEY,
  PRESET_LIST_VERSION,
  PRESET_PERSONA_NAMES,
  PRESET_SAVED_AT,
  TTS_MODEL_BY_ENGINE,
  downloadPersonaJson,
  downloadPersonaLibraryJson,
  downloadWorldBookJson,
  emptyWorldBook,
  fileToPersistentAvatarDataUrl,
  fixPresetAvatarUrls,
  mergePresetPersonas,
  mergeWorldBooks,
  npcListToText,
  parsePersonaJson,
  parsePersonaLibrary,
  parseWorldBookJsonText,
  pruneDismissedPresetNames,
  readPersonaFileText,
  resolveTtsModel,
  sanitizeGirlfriendPersona,
  sanitizeNpcList,
  sanitizeWorldBook,
  shrinkAvatarDataUrl,
  type GirlfriendPersona,
  type CloneEngineSlug,
  type PersonaGender,
  type PersonaWorldBook,
  type WorldBookEntry,
} from "@/lib/personas"
import {
  fetchUserSettings,
  loadLocalPrefs,
  mergePrefsUnion,
  migrateDefaultModel,
  sanitizeClonedVoices,
  saveLocalPrefs,
  upsertUserSettings,
  type UserPrefs,
} from "@/lib/userSettings"

const MAX_PERSONAS = 20

export type PersonaDraft = {
  name: string
  /** 角色性别：缺省女性；男生角色走男性模板（人称与亲密场景规范） */
  gender: PersonaGender
  avatarUrl: string
  basic: string
  detail: string
  example: string
  /** 空串 = 跟随全局语音 */
  voiceId: string
  toneNote: string
  /** 当前音色绑定的朗读引擎（克隆音色与引擎绑定） */
  voiceEngine?: CloneEngineSlug
  /** 用内置/跟随音色朗读时走 2.8-hd 旗舰引擎（缺省跟随全局 HD 开关） */
  voiceHd: boolean
  /** 编辑中的世界书（保存时随角色入库） */
  worldBook?: PersonaWorldBook
  /** 周围人物（NPC）编辑文本：一行一个，「名字：设定」；保存时解析成结构化列表 */
  npcsText: string
}

const BLANK_DRAFT: PersonaDraft = {
  name: "",
  gender: "female",
  avatarUrl: "",
  basic: "",
  detail: "",
  example: "",
  voiceId: "",
  toneNote: "",
  voiceEngine: undefined,
  voiceHd: false,
  worldBook: undefined,
  npcsText: "",
}

function sanitizeList(raw: unknown): GirlfriendPersona[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((p) => sanitizeGirlfriendPersona(p))
    .filter((p): p is GirlfriendPersona => !!p)
}

/** 角色管理页 Logic：列表状态 / 编辑草稿 / 云同步 / 音色克隆与试听 */
export function usePersonas() {
  const navigate = useNavigate()
  const cc = useCostConfirm()

  const [personas, setPersonas] = useState<GirlfriendPersona[]>(() => {
    const local = loadLocalPrefs()
    return mergePresetPersonas(
      fixPresetAvatarUrls(sanitizeList(local.girlfriendPersonas)),
      pruneDismissedPresetNames(local.dismissedPresetNames, local.presetListV),
    )
  })
  const [dismissed, setDismissed] = useState<string[]>(() => {
    const local = loadLocalPrefs()
    return pruneDismissedPresetNames(local.dismissedPresetNames, local.presetListV)
  })
  const [customVoiceId, setCustomVoiceId] = useState<string>(
    () => loadLocalPrefs().customVoiceId ?? "",
  )
  const [customVoiceName, setCustomVoiceName] = useState<string>(
    () => loadLocalPrefs().customVoiceName ?? "",
  )

  const [query, setQuery] = useState("")
  const [sortByName, setSortByName] = useState(false)
  const [actionMessage, setActionMessage] = useState("")

  const [editorOpen, setEditorOpen] = useState(false)
  const [draft, setDraft] = useState<PersonaDraft>(BLANK_DRAFT)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [cloneBusy, setCloneBusy] = useState(false)
  const [voiceMessage, setVoiceMessage] = useState("")
  const [previewBusy, setPreviewBusy] = useState(false)
  const [needsRhLogin, setNeedsRhLogin] = useState(false)

  /** 后端 412 / rh_login_required：亮出登录引导条，而不是把技术码甩给用户 */
  const markLoginRequired = useCallback((err: unknown) => {
    const anyErr = err as { message?: string; error?: string } | null
    const msg =
      typeof err === "string"
        ? err
        : anyErr?.message || anyErr?.error || ""
    if (/412|rh_login_required|login_required|SANDBOX_TOKEN/i.test(msg)) {
      setNeedsRhLogin(true)
    }
  }, [])

  // 云 hydrate：登录后进本页拉一次。资产（角色库/音色库/参考图槽位）做条目级
  // 并集——不再整包比 updatedAt（本地一旦更新过任何设置就会吞掉其他设备刚上传
  // 的角色头像/参考图）；并集结果落本地并回推一次，让账号数据收敛为全集
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const rec = await fetchUserSettings()
        const prefs = rec?.prefs ? migrateDefaultModel(rec.prefs) : null
        if (cancelled || !prefs) return
        const local = loadLocalPrefs()
        const merged = mergePrefsUnion(local, prefs)
        const nextLocal: UserPrefs = {
          ...local,
          girlfriendPersonas:
            merged.girlfriendPersonas ?? local.girlfriendPersonas,
          dismissedPresetNames:
            merged.dismissedPresetNames ?? local.dismissedPresetNames,
          presetListV: merged.presetListV ?? PRESET_LIST_VERSION,
          personaTombstones: merged.personaTombstones ?? local.personaTombstones,
          clonedVoices: merged.clonedVoices ?? local.clonedVoices,
          globalRefSlots: merged.globalRefSlots ?? local.globalRefSlots,
          updatedAt: Math.max(local.updatedAt ?? 0, prefs.updatedAt ?? 0),
        }
        const assetKeys = [
          "girlfriendPersonas",
          "dismissedPresetNames",
          "presetListV",
          "personaTombstones",
          "clonedVoices",
          "globalRefSlots",
        ] as const
        const pick = (src: UserPrefs) =>
          JSON.stringify(assetKeys.map((k) => src[k] ?? null))
        if (pick(nextLocal) !== pick(local)) saveLocalPrefs(nextLocal)
        // 语音/当前音色这类标量偏好：仅在云端整体更新时采用云端值
        const scalarSrc =
          (prefs.updatedAt ?? 0) >= (local.updatedAt ?? 0) ? prefs : local
        if (typeof scalarSrc.customVoiceId === "string") {
          setCustomVoiceId(scalarSrc.customVoiceId)
        }
        if (typeof scalarSrc.customVoiceName === "string") {
          setCustomVoiceName(scalarSrc.customVoiceName)
        }
        setPersonas(
          mergePresetPersonas(
            fixPresetAvatarUrls(sanitizeList(nextLocal.girlfriendPersonas)),
            pruneDismissedPresetNames(
              nextLocal.dismissedPresetNames,
              nextLocal.presetListV,
            ),
          ),
        )
        setDismissed(
          pruneDismissedPresetNames(
            nextLocal.dismissedPresetNames,
            nextLocal.presetListV,
          ),
        )
        // 并集里含本地独有素材（云端没有的）→ 回推一次（写入端还有并集兜底）
        if (pick(merged) !== pick(prefs)) {
          void upsertUserSettings({
            prefs: { ...merged, updatedAt: Date.now() },
            apiNote: prefs.apiInput || local.apiInput || "",
          }).catch(() => undefined)
        }
      } catch (err) {
        markLoginRequired(err)
        /* 未登录或网络失败：继续用本地角色库 */
      }
    })().catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [markLoginRequired])

  // 刷新后接着等本页发起的进行中朗读 / 克隆任务，完成后自动播出来
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const models = [
        "minimax-speech-02-turbo",
        "minimax-speech-2-8-turbo",
        "minimax-voice-clone",
      ] as const
      for (const model of models) {
        if (cancelled) return
        const items = await loadAigcHistory(model, {
          status: "running",
          perPage: 5,
        })
        for (const item of items) {
          if (cancelled) return
          const result = await resumeAigcJob({
            jobId: item.jobId,
            model: item.model,
          })
          if (cancelled) return
          if (result.status === "success" && result.url) {
            setVoiceMessage("刚有一个没等完的任务好了，这是结果：")
            const audio = new Audio(result.url)
            void audio.play().catch(() => undefined)
          }
        }
      }
    })().catch(() => {
      /* 恢复失败静默处理，用户可以再点一次试听 */
    })
    return () => {
      cancelled = true
    }
  }, [])

  // 操作提示自动消失
  useEffect(() => {
    if (!actionMessage) return
    const t = window.setTimeout(() => setActionMessage(""), 4200)
    return () => window.clearTimeout(t)
  }, [actionMessage])

  const persistPersonas = useCallback(
    async (
      nextList: GirlfriendPersona[],
      nextDismissed: string[],
      okMsg?: string,
      opts?: { tombstoneName?: string },
    ) => {
      setPersonas(nextList)
      setDismissed(nextDismissed)
      const local = loadLocalPrefs()
      // 删除角色记墓碑：多端并集合并时旧副本里的这条不会复活
      const tombName = opts?.tombstoneName
      const prevTomb = Array.isArray(local.personaTombstones)
        ? local.personaTombstones.filter(
            (t): t is { name: string; deletedAt: number } =>
              !!t && typeof t.name === "string" && t.name !== tombName,
          )
        : []
      const prefs: UserPrefs = {
        ...local,
        girlfriendPersonas: nextList,
        dismissedPresetNames: nextDismissed,
        presetListV: PRESET_LIST_VERSION,
        ...(tombName
          ? {
              personaTombstones: [
                ...prevTomb,
                { name: tombName, deletedAt: Date.now() },
              ]
                .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0))
                .slice(0, 50),
            }
          : {}),
        updatedAt: Date.now(),
      }
      saveLocalPrefs(prefs)
      try {
        await upsertUserSettings({ prefs, apiNote: prefs.apiInput || "" })
        if (okMsg) setActionMessage(okMsg)
      } catch (err) {
        markLoginRequired(err)
        if (okMsg) setActionMessage(`${okMsg}（云端同步稍后重试）`)
      }
    },
    [markLoginRequired],
  )

  const persistVoicePref = useCallback(
    async (id: string, name: string, engine?: CloneEngineSlug) => {
    setCustomVoiceId(id)
    setCustomVoiceName(name)
    // 新克隆的音色同步进全局音色库（聊天页语音设置里可命名/切换/删除）
    const prevVoices = sanitizeClonedVoices(loadLocalPrefs().clonedVoices)
    const isClone = id.startsWith(`${CLONE_VOICE_ID}-`)
    const clonedVoices =
      isClone && !prevVoices.some((v) => v.voiceId === id)
        ? [
            {
              voiceId: id,
              name,
              engine:
                engine === "speech-02-turbo"
                  ? ("speech-02-turbo" as const)
                  : ("speech-2.8-turbo" as const),
              createdAt: Date.now(),
            },
            ...prevVoices,
          ].slice(0, 20)
        : prevVoices
    const prefs: UserPrefs = {
      ...loadLocalPrefs(),
      customVoiceId: id,
      customVoiceName: name,
      customVoiceEngine: engine,
      clonedVoices,
      updatedAt: Date.now(),
    }
    saveLocalPrefs(prefs)
    try {
      await upsertUserSettings({ prefs, apiNote: prefs.apiInput || "" })
    } catch (err) {
      /* 云端同步失败不挡本地使用，登录失效时亮引导条 */
      markLoginRequired(err)
    }
  }, [markLoginRequired])

  const visiblePersonas = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? personas.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.basic.toLowerCase().includes(q),
        )
      : [...personas]
    // 内置预设固定占第一个卡位（savedAt 是标记值 1，按时间排会沉底，这里单独提权）
    const savedRank = (x: GirlfriendPersona) =>
      x.savedAt === PRESET_SAVED_AT ? Number.MAX_SAFE_INTEGER : (x.savedAt ?? 0)
    const sorted = sortByName
      ? list.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
      : list.sort((a, b) => savedRank(b) - savedRank(a))
    return sorted.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))
  }, [personas, query, sortByName])

  const nameConflict = useMemo(
    () =>
      personas.some(
        (item) =>
          item.name && item.name === draft.name.trim() && item.basic !== draft.basic.trim(),
      ),
    [personas, draft.name, draft.basic],
  )

  const totalChars =
    draft.basic.length + draft.detail.length + draft.example.length
  const canSave = Boolean(draft.basic.trim())

  const openCreate = useCallback(() => {
    setDraft(BLANK_DRAFT)
    setVoiceMessage("")
    setEditorOpen(true)
  }, [])

  const openEdit = useCallback((persona: GirlfriendPersona) => {
    setDraft({
      name: persona.name,
      gender: persona.gender === "male" ? "male" : "female",
      avatarUrl: persona.avatarUrl ?? "",
      basic: persona.basic,
      detail: persona.detail ?? "",
      example: persona.example ?? "",
      voiceId: persona.voiceIdentity?.voiceId ?? "",
      toneNote: persona.voiceIdentity?.toneNote ?? "",
      voiceEngine: persona.voiceIdentity?.engine,
      voiceHd: persona.voiceIdentity?.hd ?? false,
      // 深拷贝一份（sanitize 会重建对象）：编辑中改世界书不直接动库里的角色
      worldBook: sanitizeWorldBook(persona.worldBook),
      npcsText: npcListToText(persona.npcs),
    })
    setVoiceMessage("")
    setEditorOpen(true)
  }, [])

  const closeEditor = useCallback(() => setEditorOpen(false), [])

  const setDraftField = useCallback(
    (field: keyof PersonaDraft, value: string | boolean) => {
      setDraft((d) => ({ ...d, [field]: value }))
    },
    [],
  )

  const saveDraft = useCallback(() => {
    const cleaned = sanitizeGirlfriendPersona({
      name: draft.name,
      gender: draft.gender,
      avatarUrl: draft.avatarUrl || undefined,
      basic: draft.basic,
      detail: draft.detail || undefined,
      example: draft.example || undefined,
      worldBook: draft.worldBook?.entries?.length ? draft.worldBook : undefined,
      npcs: sanitizeNpcList(draft.npcsText),
      voiceIdentity:
        draft.voiceId.trim() || draft.toneNote.trim() || draft.voiceHd
          ? {
              voiceId: draft.voiceId.trim() || undefined,
              toneNote: draft.toneNote.trim() || undefined,
              engine: draft.voiceEngine,
              hd: draft.voiceHd || undefined,
            }
          : undefined,
    })
    if (!cleaned) {
      setActionMessage("角色还缺「基础设定」，补一下再保存")
      return
    }
    const entry: GirlfriendPersona = { ...cleaned, savedAt: Date.now() }
    const next = [
      entry,
      ...personas.filter((item) => item.name !== entry.name),
    ].slice(0, MAX_PERSONAS)
    void persistPersonas(next, dismissed, `角色「${entry.name}」已保存`)
    setEditorOpen(false)
  }, [draft, personas, dismissed, persistPersonas])

  const deletePersona = useCallback(
    (savedAt: number) => {
      const target = personas.find((item) => item.savedAt === savedAt)
      const next = personas.filter((item) => item.savedAt !== savedAt)
      // 删的是内置预设 → 记进名单，刷新后不再复活（与 Home 同逻辑）
      if (target && PRESET_PERSONA_NAMES.has(target.name)) {
        const nextDismissed = Array.from(new Set([...dismissed, target.name]))
        void persistPersonas(
          next,
          nextDismissed,
          `内置角色「${target.name}」已移除，点顶部「恢复内置角色」随时找回，导入同名角色卡可直接顶替`,
        )
        return
      }
      void persistPersonas(
        next,
        dismissed,
        "角色已从角色库删除",
        target ? { tombstoneName: target.name } : undefined,
      )
    },
    [personas, dismissed, persistPersonas],
  )

  /** 恢复被移除的内置角色（免密码）：清空隐藏名单，预设重新注入第一个卡位 */
  const restorePresetPersonas = useCallback(() => {
    if (!dismissed.length) return
    const local = loadLocalPrefs()
    const nextList = mergePresetPersonas(
      fixPresetAvatarUrls(sanitizeList(local.girlfriendPersonas)),
      [],
    )
    void persistPersonas(nextList, [], "内置角色已恢复到角色库")
  }, [dismissed.length, persistPersonas])

  const togglePin = useCallback(
    (savedAt: number) => {
      const target = personas.find((item) => item.savedAt === savedAt)
      if (!target) return
      const next = personas.map((item) =>
        item.savedAt === savedAt ? { ...item, pinned: !item.pinned } : item,
      )
      void persistPersonas(
        next,
        dismissed,
        target.pinned ? "已取消置顶" : `「${target.name}」已置顶`,
      )
    },
    [personas, dismissed, persistPersonas],
  )

  /** 导入（单角色对象或整库数组都吃）：直接入库存云同步，同名覆盖 */
  const importPersonaText = useCallback(
    (text: string): string | null => {
      const r = parsePersonaLibrary(text)
      if (r.error || !r.personas?.length) return r.error || "导入失败"
      let working = [...personas]
      r.personas.forEach((item, idx) => {
        const cleaned = sanitizeGirlfriendPersona({
          ...item,
          savedAt: Date.now() + idx,
        })
        if (!cleaned) return
        working = [
          cleaned,
          ...working.filter((x) => x.name !== cleaned.name),
        ]
      })
      working = working.slice(0, MAX_PERSONAS)
      void persistPersonas(
        working,
        dismissed,
        `已导入 ${r.personas.length} 个角色（同名已覆盖）`,
      )
      return null
    },
    [personas, dismissed, persistPersonas],
  )

  /** 把解析出的角色填进编辑表单（avatarOverride 优先，PNG 卡就用图本身当头像） */
  const adoptPersonaIntoDraft = useCallback(
    (p: GirlfriendPersona, avatarOverride?: string) => {
      setDraft((d) => ({
        ...d,
        name: p.name || d.name,
        gender: p.gender ?? d.gender,
        basic: p.basic,
        detail: p.detail ?? d.detail,
        example: p.example ?? d.example,
        avatarUrl: avatarOverride || p.avatarUrl || d.avatarUrl,
        voiceId: p.voiceIdentity?.voiceId ?? d.voiceId,
        toneNote: p.voiceIdentity?.toneNote ?? d.toneNote,
        voiceEngine: p.voiceIdentity?.engine ?? d.voiceEngine,
        voiceHd: p.voiceIdentity?.hd ?? d.voiceHd,
        // 卡里带了世界书/NPC 就一起接住；没带则保留表单里已有的
        worldBook: p.worldBook ?? d.worldBook,
        npcsText: p.npcs?.length ? npcListToText(p.npcs) : d.npcsText,
      }))
      setEditorOpen(true)
    },
    [],
  )

  /** 把一本世界书挂到当前编辑草稿（独立世界书文件 / 无角色本体的 JSON 用） */
  const adoptWorldBookIntoDraft = useCallback((book: PersonaWorldBook) => {
    setDraft((d) => ({ ...d, worldBook: mergeWorldBooks(d.worldBook, book) }))
    setEditorOpen(true)
  }, [])

  /** JSON 文本解析后填入表单（不入库）。
   *  返回 { ok } = 成功提示；{ error } = 失败原因。
   *  角色卡（含内嵌世界书）走角色解析；独立世界书文件自动挂到当前编辑的角色上 */
  const applyJsonToForm = useCallback(
    (text: string): { ok?: string; error?: string } => {
      const r = parsePersonaJson(text)
      if (r.persona) {
        const p = r.persona
        adoptPersonaIntoDraft(p)
        const bits = [
          "已填入左侧表单",
          p.worldBook?.entries?.length
            ? `含世界书 ${p.worldBook.entries.length} 条`
            : "",
          p.npcs?.length ? `含 NPC ${p.npcs.length} 名` : "",
        ].filter(Boolean)
        return { ok: `${bits.join("，")}，确认后保存` }
      }
      // 角色卡没解析出来：按独立世界书文件试一次，成功就挂到当前编辑的角色
      const wb = parseWorldBookJsonText(text)
      if (wb.book) {
        adoptWorldBookIntoDraft(wb.book)
        return {
          ok: `世界书已挂到当前角色（${wb.book.entries.length} 条），确认后保存`,
        }
      }
      return { error: r.error || "解析失败" }
    },
    [adoptPersonaIntoDraft, adoptWorldBookIntoDraft],
  )

  /**
   * 角色卡文件解析后填入表单（编辑器「选角色卡文件」）：
   * PNG 卡把图本身压成站内持久头像直接填上，内嵌世界书一并带入；JSON 卡走同一解析。
   */
  const applyFileToForm = useCallback(
    async (file: File): Promise<{ ok?: string; error?: string }> => {
      const isPng = /\.png$/i.test(file.name) || file.type === "image/png"
      const text = await readPersonaFileText(file)
      if (!text) {
        return {
          error: isPng
            ? "这张图片里没有嵌酒馆角色卡数据，试试下载「JSON 格式」的角色卡再导入"
            : "文件读不出来，换一个再试",
        }
      }
      let pngAvatar = ""
      if (isPng) {
        try {
          pngAvatar = await fileToPersistentAvatarDataUrl(file)
        } catch {
          pngAvatar = ""
        }
      }
      const r = parsePersonaJson(text)
      if (r.persona) {
        const p = r.persona
        // 卡内自带的大体积 data:image 头像压小，防撑爆存档
        let ownAvatar = p.avatarUrl ?? ""
        if (!pngAvatar && ownAvatar.startsWith("data:image")) {
          ownAvatar = await shrinkAvatarDataUrl(ownAvatar)
        }
        adoptPersonaIntoDraft(
          { ...p, avatarUrl: ownAvatar || undefined },
          pngAvatar || undefined,
        )
        const bits = [
          isPng ? "已从 PNG 角色卡填入表单" : "已从角色卡填入表单",
          pngAvatar ? "图片已设为头像" : "",
          p.worldBook?.entries?.length
            ? `世界书 ${p.worldBook.entries.length} 条已带入`
            : "",
          p.npcs?.length ? `NPC ${p.npcs.length} 名已带入` : "",
        ].filter(Boolean)
        return { ok: `${bits.join("，")}，确认后保存` }
      }
      const wb = parseWorldBookJsonText(text)
      if (wb.book) {
        adoptWorldBookIntoDraft(wb.book)
        return {
          ok: `世界书已挂到当前角色（${wb.book.entries.length} 条），确认后保存`,
        }
      }
      // 整库备份（多角色数组）不适合填进单角色表单：指引走顶栏直接入库
      try {
        const maybe = JSON.parse(text)
        if (Array.isArray(maybe) && maybe.length) {
          return {
            error:
              "这个文件是整库备份（里面有多个角色），请改用页面顶部的「导入」按钮直接入库",
          }
        }
      } catch {
        /* 非 JSON 文本走下面的通用报错 */
      }
      return { error: r.error || "解析失败" }
    },
    [adoptPersonaIntoDraft, adoptWorldBookIntoDraft],
  )

  /**
   * 角色卡文件直接入库（顶栏「导入」）：PNG 卡把图本身设为头像（单卡直接顶替，
   * 多卡时给没有头像的卡），内嵌世界书、语音身份等全部信息一起入库并云同步。
   */
  const importPersonaFile = useCallback(
    async (file: File): Promise<{ ok?: string; error?: string }> => {
      const isPng = /\.png$/i.test(file.name) || file.type === "image/png"
      const text = await readPersonaFileText(file)
      if (!text) {
        return {
          error: isPng
            ? "这张图片里没有嵌酒馆角色卡数据，试试下载「JSON 格式」的角色卡再导入"
            : "文件读不出来，换一个再试",
        }
      }
      let pngAvatar = ""
      if (isPng) {
        try {
          pngAvatar = await fileToPersistentAvatarDataUrl(file)
        } catch {
          pngAvatar = ""
        }
      }
      const r = parsePersonaLibrary(text)
      if (r.error || !r.personas?.length) {
        if (!isPng) {
          const wb = parseWorldBookJsonText(text)
          if (wb.book) {
            return {
              error:
                "这是一本独立的世界书（没有角色设定本体），不能单独入库——请先点角色的「编辑」，用「导入世界书」把它挂到角色上",
            }
          }
        }
        return { error: r.error || "导入失败" }
      }
      const single = r.personas.length === 1
      let working = [...personas]
      let wbCount = 0
      let npcCount = 0
      for (let i = 0; i < r.personas.length; i++) {
        const p = r.personas[i]
        let avatarUrl = p.avatarUrl ?? ""
        // PNG 卡：图本身就是卡面——单卡直接顶替为头像；多卡时补给没有头像的卡
        if (pngAvatar && (single || !avatarUrl)) avatarUrl = pngAvatar
        else if (avatarUrl.startsWith("data:image")) {
          avatarUrl = await shrinkAvatarDataUrl(avatarUrl)
        }
        const cleaned = sanitizeGirlfriendPersona({
          ...p,
          avatarUrl: avatarUrl || undefined,
          savedAt: Date.now() + i,
        })
        if (!cleaned) continue
        wbCount = Math.max(wbCount, cleaned.worldBook?.entries?.length ?? 0)
        npcCount = Math.max(npcCount, cleaned.npcs?.length ?? 0)
        working = [
          cleaned,
          ...working.filter((x) => x.name !== cleaned.name),
        ]
      }
      working = working.slice(0, MAX_PERSONAS)
      const bits = [
        `已导入 ${r.personas.length} 个角色`,
        pngAvatar ? "PNG 图已设为头像" : "",
        wbCount ? `世界书 ${wbCount} 条` : "",
        npcCount ? `NPC ${npcCount} 名` : "",
        "同名已覆盖",
      ].filter(Boolean)
      void persistPersonas(working, dismissed, bits.join("，"))
      return { ok: bits.join("，") }
    },
    [personas, dismissed, persistPersonas],
  )

  /* ===== 世界书编辑（全部作用于当前草稿，保存角色时才入库） ===== */

  /** 导入独立世界书文件/文本 → 追加到当前草稿；返回错误信息或 null=成功 */
  const importWorldBookText = useCallback(
    (text: string): { ok?: string; error?: string } => {
      const r = parseWorldBookJsonText(text)
      if (!r.book) return { error: r.error || "导入失败" }
      const incoming = r.book
      const prevCount = draft.worldBook?.entries?.length ?? 0
      const merged = mergeWorldBooks(draft.worldBook, incoming)
      setDraft((d) => ({ ...d, worldBook: merged }))
      return {
        ok: `已导入世界书${incoming.name ? `「${incoming.name}」` : ""}：新增 ${merged.entries.length - prevCount} 条，当前共 ${merged.entries.length} 条`,
      }
    },
    [draft.worldBook],
  )

  /** 选文件导入世界书（.json；酒馆 PNG 卡内嵌的世界书请走「选角色卡文件」整卡导入） */
  const importWorldBookFile = useCallback(
    async (file: File): Promise<{ ok?: string; error?: string }> => {
      const text = await readPersonaFileText(file)
      if (!text) return { error: "文件读不出来，换一个再试" }
      return importWorldBookText(text)
    },
    [importWorldBookText],
  )

  const setDraftWorldBookMeta = useCallback(
    (patch: Partial<Pick<PersonaWorldBook, "name" | "scanDepth" | "recursiveScanning">>) => {
      setDraft((d) => ({
        ...d,
        worldBook: { ...(d.worldBook ?? emptyWorldBook()), ...patch },
      }))
    },
    [],
  )

  const addDraftWorldEntry = useCallback(() => {
    setDraft((d) => {
      const book = d.worldBook ?? emptyWorldBook()
      const nextId = book.entries.length
        ? Math.max(...book.entries.map((e) => e.id)) + 1
        : 0
      const entry: WorldBookEntry = {
        id: nextId,
        keys: [],
        secondaryKeys: [],
        comment: "",
        content: "",
        constant: false,
        selective: false,
        enabled: true,
        position: "before_char",
        order: 100,
        caseSensitive: false,
        probability: 100,
      }
      return { ...d, worldBook: { ...book, entries: [...book.entries, entry] } }
    })
  }, [])

  const updateDraftWorldEntry = useCallback(
    (id: number, patch: Partial<WorldBookEntry>) => {
      setDraft((d) => {
        if (!d.worldBook) return d
        return {
          ...d,
          worldBook: {
            ...d.worldBook,
            entries: d.worldBook.entries.map((e) =>
              e.id === id ? { ...e, ...patch } : e,
            ),
          },
        }
      })
    },
    [],
  )

  const deleteDraftWorldEntry = useCallback((id: number) => {
    setDraft((d) => {
      if (!d.worldBook) return d
      const entries = d.worldBook.entries.filter((e) => e.id !== id)
      return {
        ...d,
        worldBook: entries.length ? { ...d.worldBook, entries } : undefined,
      }
    })
  }, [])

  const clearDraftWorldBook = useCallback(() => {
    setDraft((d) => ({ ...d, worldBook: undefined }))
  }, [])

  /** 导出某个角色的世界书为独立 JSON（酒馆 World Info 可直接导入） */
  const exportWorldBook = useCallback(
    (persona: GirlfriendPersona): string | null => {
      if (!persona.worldBook?.entries?.length) {
        return "这个角色没有世界书可导出"
      }
      downloadWorldBookJson(persona)
      return null
    },
    [],
  )

  /** 头像上传：压缩成站内 data:image（外链签名会过期，转存后永不变破图） */
  const uploadDraftAvatar = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setActionMessage("请选一张图片当头像")
      return
    }
    setAvatarBusy(true)
    try {
      const url = await fileToPersistentAvatarDataUrl(file)
      setDraft((d) => ({ ...d, avatarUrl: url }))
    } catch {
      setActionMessage("头像上传失败，换一张图再试")
    } finally {
      setAvatarBusy(false)
    }
  }, [])

  /** 克隆音色（复用已装的 minimax-voice-clone 链路），成功即选中给当前角色 */
  const cloneVoiceFromFile = useCallback(
    (file: File) => {
      if (!/\.(mp3|wav)$/i.test(file.name)) {
        setVoiceMessage("请上传 mp3 或 wav 格式的音频文件")
        return
      }
      if (file.size > 10 * 1024 * 1024) {
        setVoiceMessage("音频文件太大了，请控制在 10MB 以内")
        return
      }
      cc.runWithCostConfirm(() => {
        void (async () => {
          setCloneBusy(true)
          setVoiceMessage("")
          try {
            setVoiceMessage("正在上传音频样本…")
            const uploaded = await uploadAigcMedia(file, "audio")
            const sampleUrl = uploaded.downloadUrl
            if (!sampleUrl) {
              throw new Error("音频上传没有拿到可用地址，请换个文件再试")
            }
            setVoiceMessage("正在克隆音色，大约要等一分钟…")
            // voice_id 全局唯一：固定 ID 二次克隆必撞「Voice clone ID duplicate」
            // （内置小柔音色已占用 vibex-gf-voice），每次克隆生成带时间戳的新 ID
            const genVoiceId = () =>
              `${CLONE_VOICE_ID}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
            let newVoiceId = genVoiceId()
            const doClone = (vid: string) =>
              callAigcAndPoll("minimax-voice-clone", {
                text: "这是我的专属声音，你听出来了吗？",
                model: "speech-2.8-turbo",
                custom_voice_id: vid,
                audio: sampleUrl,
                accuracy: 0.8,
                need_noise_reduction: true,
                need_volume_normalization: true,
                page: "personas",
              })
            let result = await doClone(newVoiceId)
            if (
              result.status !== "success" &&
              /duplicate|重复/i.test(formatAigcFailureMessage(result))
            ) {
              // submit 撞网关超时被自动重发时，同一编号可能已在上游登记 → 换新编号重来一次
              newVoiceId = genVoiceId()
              setVoiceMessage("声音编号被占用了，正在换新编号重新克隆…")
              result = await doClone(newVoiceId)
            }
            if (result.status !== "success") {
              if (result.errorKind === "login_required") setNeedsRhLogin(true)
              const msg = formatAigcFailureMessage(result)
              throw new Error(
                /too short|duration/i.test(msg)
                  ? "音频太短了，请录 10 秒以上连续说话再上传"
                  : msg,
              )
            }
            const stamp = new Date()
            const label = `我的音色 · ${stamp.toLocaleDateString("zh-CN")} ${stamp.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`
            await persistVoicePref(newVoiceId, label, "speech-2.8-turbo")
            setDraft((d) => ({
              ...d,
              voiceId: newVoiceId,
              voiceEngine: "speech-2.8-turbo",
            }))
            if (result.url) {
              setVoiceMessage("克隆好了，刚才是效果试听：")
              const audio = new Audio(result.url)
              void audio.play().catch(() => undefined)
            } else {
              setVoiceMessage("音色克隆好了，已选中给这个角色")
            }
          } catch (err) {
            const anyErr = err as { message?: string }
            setVoiceMessage(anyErr?.message || "音色克隆失败了，请稍后再试")
          } finally {
            setCloneBusy(false)
          }
        })()
      }, "克隆一次音色消耗 ¥3.12，实际扣费以 RunningHub 账单为准")
    },
    [cc, persistVoicePref],
  )

  /** 试听当前选中的音色（一句话，按字数计费几分钱） */
  const previewVoice = useCallback(() => {
    const voiceId = draft.voiceId.trim() || customVoiceId || BUILTIN_TTS_VOICE
    // 克隆音色的引擎：编辑中的角色用 draft 的引擎标记，跟随全局时用偏好里记的引擎；
    // 无标记的存量克隆音色优先试 2.8（失败自动回退 02，成功写回标记），内置音色走 2.8/HD
    const engineHint = draft.voiceId.trim()
      ? draft.voiceEngine
      : voiceId === customVoiceId
        ? loadLocalPrefs().customVoiceEngine
        : undefined
    const isClone = voiceId !== BUILTIN_TTS_VOICE
    const ttsModel = isClone
      ? engineHint === "speech-02-turbo"
        ? TTS_MODEL_BY_ENGINE["speech-02-turbo"]
        : TTS_MODEL_BY_ENGINE["speech-2.8-turbo"]
      : resolveTtsModel(voiceId, engineHint, draft.voiceHd)
    const tryFallback = isClone && !engineHint
    cc.runWithCostConfirm(() => {
      void (async () => {
        setPreviewBusy(true)
        setVoiceMessage("")
        try {
          const body = {
            text: "嗨，以后我就用这个声音跟你说话啦～",
            voice_id: voiceId,
            emotion: "happy",
            speed: 1,
            vol: 1,
            pitch: 0,
            job_mode: "subscribe",
            audio_format: "mp3",
            channel: 1,
            english_normalization: false,
            page: "personas",
          }
          let result = await callAigcAndPoll(ttsModel, body)
          let usedModel = ttsModel
          if (result.status !== "success" && tryFallback) {
            result = await callAigcAndPoll(CLONE_FALLBACK_TTS_MODEL, body)
            usedModel = CLONE_FALLBACK_TTS_MODEL
          }
          if (result.status === "success" && result.url) {
            // 试出来的引擎写回：这只克隆音色以后直接命中，不再试错
            if (tryFallback && voiceId === customVoiceId) {
              const usedEngine =
                usedModel === CLONE_FALLBACK_TTS_MODEL
                  ? "speech-02-turbo"
                  : "speech-2.8-turbo"
              await persistVoicePref(
                customVoiceId,
                customVoiceName || "我的音色",
                usedEngine,
              )
              setDraft((d) => ({ ...d, voiceEngine: usedEngine }))
            }
            const audio = new Audio(result.url)
            void audio.play().catch(() => {
              setVoiceMessage("浏览器拦住了自动播放，再点一次试听")
            })
          } else if (result.status !== "success") {
            if (result.errorKind === "login_required") setNeedsRhLogin(true)
            setVoiceMessage(formatAigcFailureMessage(result))
          }
        } catch {
          setVoiceMessage("试听失败了，稍后再试一次")
        } finally {
          setPreviewBusy(false)
        }
      })()
    }, "试听只读一句话，按字数计费（一般几分钱），实际扣费以 RunningHub 账单为准")
  }, [
    cc,
    customVoiceId,
    customVoiceName,
    persistVoicePref,
    draft.voiceId,
    draft.voiceEngine,
    draft.voiceHd,
  ])

  /** 用她开聊：交接给 Home 建会话 */
  const startChatWith = useCallback(
    (persona: GirlfriendPersona) => {
      try {
        sessionStorage.setItem(
          PERSONA_PENDING_CHAT_KEY,
          JSON.stringify(persona),
        )
      } catch {
        /* 隐私模式等存不进去：至少跳回聊天页 */
      }
      navigate("/")
    },
    [navigate],
  )

  const goHome = useCallback(() => navigate("/"), [navigate])
  const toggleSort = useCallback(() => setSortByName((v) => !v), [])
  const exportOne = useCallback((persona: GirlfriendPersona) => {
    downloadPersonaJson(persona)
  }, [])
  const exportAll = useCallback(() => {
    downloadPersonaLibraryJson(personas)
  }, [personas])

  const voiceOptions = useMemo(() => {
    const options = [
      {
        id: "",
        label: "跟随全局语音",
        hint: customVoiceId ? "用语音设置里克隆好的音色" : "用内置音色",
      },
      { id: BUILTIN_TTS_VOICE, label: BUILTIN_TTS_VOICE_LABEL, hint: "默认小柔音色" },
    ]
    if (customVoiceId && customVoiceId !== BUILTIN_TTS_VOICE) {
      options.push({
        id: customVoiceId,
        label: customVoiceName || "我的克隆音色",
        hint: "用你的样本音频克隆出来的",
      })
    }
    return options
  }, [customVoiceId, customVoiceName])

  return {
    personas,
    visiblePersonas,
    query,
    setQuery,
    sortByName,
    toggleSort,
    actionMessage,
    editorOpen,
    openCreate,
    openEdit,
    closeEditor,
    draft,
    setDraftField,
    avatarBusy,
    uploadDraftAvatar,
    nameConflict,
    totalChars,
    canSave,
    saveDraft,
    deletePersona,
    dismissed,
    restorePresetPersonas,
    togglePin,
    startChatWith,
    importPersonaText,
    importPersonaFile,
    applyJsonToForm,
    applyFileToForm,
    importWorldBookText,
    importWorldBookFile,
    setDraftWorldBookMeta,
    addDraftWorldEntry,
    updateDraftWorldEntry,
    deleteDraftWorldEntry,
    clearDraftWorldBook,
    exportWorldBook,
    exportOne,
    exportAll,
    goHome,
    voiceOptions,
    cloneBusy,
    cloneVoiceFromFile,
    voiceMessage,
    previewBusy,
    previewVoice,
    needsRhLogin,
    setNeedsRhLogin,
    costConfirm: cc,
  }
}

export type PersonasLogic = ReturnType<typeof usePersonas>
