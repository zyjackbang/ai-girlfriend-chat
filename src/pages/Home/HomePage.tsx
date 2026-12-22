import { useEffect, useState } from "react"
import { AlertTriangle, ChevronLeft, ChevronRight, Users } from "lucide-react"
import type { useHome } from "@/pages/Home/useHome"
import {
  defaultGirlStatus,
  detectTemperament,
  LLM_MODEL_OPTIONS,
} from "@/pages/Home/useHome"
import { HomeChrome } from "@/components/home/HomeChrome"
import { MessageThread } from "@/components/home/MessageThread"
import { ComposerBar } from "@/components/home/ComposerBar"
import { RefImageHistoryDialog } from "@/components/home/RefImageHistoryDialog"
import { ReleaseNotesDialog } from "@/components/home/ReleaseNotesDialog"
import { GuideDialog } from "@/components/home/GuideDialog"
import { SessionGalleryDialog } from "@/components/home/SessionGalleryDialog"
import { SettingsDialog } from "@/components/home/SettingsDialog"
import { SessionDrawer } from "@/components/home/SessionDrawer"
import { VoiceLabDialog } from "@/components/home/VoiceLabDialog"
import { RefPhotoDialog } from "@/components/home/RefPhotoDialog"
import { UserIdentityDialog } from "@/components/home/UserIdentityDialog"
import { GirlStatusDialog } from "@/components/home/GirlStatusDialog"
import { GroupChatDialog } from "@/components/home/GroupChatDialog"
import { StatusDeltaHint } from "@/components/home/StatusDeltaHint"
import { AdminPanelDialog } from "@/components/home/AdminPanelDialog"
import { CostConfirmDialog } from "@/components/rh/CostConfirmDialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useNavigate } from "react-router-dom"
import { APP_VERSION } from "@/lib/changelog"
import { redirectToRhLogin } from "@/lib/rhLogin"
import { cn } from "@/lib/utils"

export function HomePage(p: ReturnType<typeof useHome>) {
  const navigate = useNavigate()
  const isChat = p.workspace === "chat"
  const [adminPanelOpen, setAdminPanelOpen] = useState(false)
  // 版本说明：每个版本首次进入自动弹一次，之后不再打扰（本机记忆，随版本号升级重新弹）
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false)
  // 分步使用教程：右上角感叹号随时打开
  const [guideOpen, setGuideOpen] = useState(false)
  useEffect(() => {
    // 标记跟随当前版本号：升级到新版后 key 自然不同，会自动再弹一次
    const seenKey = `rh_release_notes_seen_${APP_VERSION}`
    try {
      if (localStorage.getItem(seenKey)) return
      localStorage.setItem(seenKey, "1")
      setReleaseNotesOpen(true)
    } catch {
      /* 存储不可用（隐私模式等）就不弹，不挡使用 */
    }
  }, [])
  // 切换模型确认弹窗里显示的目标模型名
  const switchTargetLabel = p.modelSwitchTarget
    ? LLM_MODEL_OPTIONS.find((o) => o.id === p.modelSwitchTarget)?.label ||
      p.modelSwitchTarget
    : ""
  // 状态与记忆是同一个弹窗的两个页卡：左键/长按头像落「状态」，右键落「记忆」
  const openGirlPanel = (tab: "status" | "memory") => {
    if (p.activeChatTemplate?.id !== "girlfriend") return
    // 老会话没有状态板 → 补一份初始值再打开，长按不会没反应
    if (!p.activeChatSession?.girlStatus && p.activeChatSessionId) {
      p.updateGirlStatus(p.activeChatSessionId, defaultGirlStatus())
    }
    p.setGirlPanelTab(tab)
    p.setGirlStatusOpen(true)
  }
  // 实验性群聊：当前女友会话开了群聊且已拉人时——顶部徽标、@点名面板、
  // 辅助气泡的朗读音色都跟着这份快照走
  const isGirlfriendSession = p.activeChatTemplate?.id === "girlfriend"
  const groupAuxPersona =
    isGirlfriendSession && p.activeChatSession?.groupChatOn
      ? p.activeChatSession.groupAux
      : undefined
  const groupAuxName = groupAuxPersona?.name?.trim() || ""
  const mainPersonaName = p.activeChatSession?.persona?.name?.trim() || "念念"
  const groupMembers =
    groupAuxPersona && groupAuxName
      ? [
          {
            name: mainPersonaName,
            avatarUrl: p.activeChatSession?.persona?.avatarUrl,
          },
          {
            name: groupAuxName,
            avatarUrl: groupAuxPersona.avatarUrl,
          },
        ]
      : []

  return (
    <div className="app-soft-canvas app-page relative flex min-h-0 flex-col overflow-hidden text-foreground">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-card/80 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 top-24 h-48 w-48 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-8 bottom-28 h-40 w-40 rounded-full bg-primary/10 blur-3xl"
      />

      <div className="relative z-10 mx-auto flex h-full min-h-0 w-full max-w-lg flex-1 flex-col px-1 py-1 sm:max-w-xl sm:px-3 sm:py-3">
        <div className="app-shell relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/80 bg-card/95 shadow-md backdrop-blur-sm sm:rounded-[2rem]">
          <SessionDrawer
            open={p.sessionDrawerOpen}
            onOpenChange={p.setSessionDrawerOpen}
            title={isChat ? "聊天对话" : "反推对话"}
            items={p.sessionList}
            activeId={p.activeSessionId}
            disabled={false}
            onCreate={p.createSessionInWorkspace}
            onSelect={p.selectSessionInWorkspace}
            onDelete={p.deleteSessionInWorkspace}
            onRename={p.renameSessionInWorkspace}
            createLabel={isChat ? "新建聊天" : "新建反推"}
          />

          <button
            type="button"
            aria-label={p.sessionDrawerOpen ? "收起对话列表" : "打开对话列表"}
            title={p.sessionDrawerOpen ? "收起对话列表" : "打开对话列表"}
            onClick={() => p.setSessionDrawerOpen(!p.sessionDrawerOpen)}
            className={cn(
              "absolute left-0 top-1/2 z-[45] flex h-12 w-4 -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-border/80 border-primary bg-primary text-primary-foreground shadow-md transition hover:bg-primary/90 hover:opacity-95 focus-visible:ring-2 focus-visible:ring-primary focus-visible:shadow-[var(--focus-ring)]",
              p.sessionDrawerOpen && "bg-secondary text-foreground",
            )}
          >
            {p.sessionDrawerOpen ? (
              <ChevronLeft className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>

          <HomeChrome
            workspace={p.workspace}
            onWorkspaceChange={p.setWorkspace}
            activeMode={p.activeMode}
            onModeChange={p.setActiveMode}
            needsRhLogin={p.needsRhLogin}
            onDismissLoginBanner={() => p.setNeedsRhLogin(false)}
            chatTemplates={p.chatTemplates}
            onCreateChatSession={(tplId) => {
              // 女友模板先进角色管理页（挑一个角色或新建，管理页里「用她开聊」）
              if (tplId === "girlfriend") {
                navigate("/personas")
                return
              }
              p.createChatSession(tplId)
            }}
            onOpenPersonas={() => navigate("/personas")}
            onOpenAdmin={() => setAdminPanelOpen(true)}
            onOpenGuide={() => setGuideOpen(true)}
            canSummarizeStoryboard={p.canSummarizeStoryboard}
            onSummarizeStoryboard={p.summarizeStoryboard}
            isSummarizingStoryboard={isChat && p.isGenerating}
            onOpenSettings={() => p.setSettingsOpen(true)}
            onOpenGallery={
              isChat && p.activeChatSession
                ? () => p.setGalleryOpen(true)
                : undefined
            }
            onOpenVoiceLab={() => p.setVoiceLabOpen(true)}
            onOpenRefPhoto={
              p.activeChatTemplate?.id === "girlfriend"
                ? () => p.setPhotoRefOpen(true)
                : undefined
            }
            onOpenGirlStatus={
              p.activeChatTemplate?.id === "girlfriend"
                ? () => openGirlPanel("status")
                : undefined
            }
            onOpenGirlMemory={
              p.activeChatTemplate?.id === "girlfriend"
                ? () => openGirlPanel("memory")
                : undefined
            }
            onOpenGroupChat={
              isGirlfriendSession && p.activeChatSession
                ? () => p.setGroupChatOpen(true)
                : undefined
            }
            usingCustomSkill={p.usingCustomSkill}
            customSkillName={p.activeCustomSkillName}
            skillFileCount={p.activeSkillFileCount}
            skillActionMessage={p.skillActionMessage}
            onExportSkill={p.exportCurrentSkill}
            onImportSkillFiles={p.importSkillFiles}
            onImportSkillFile={p.importSkillFile}
            onResetSkill={p.resetSkillToBuiltin}
            skillLibrary={p.activeSkillLibrary}
            activeSkillId={p.activeSkillId}
            onSwitchSkillPack={p.switchSkillPack}
            onDeleteSkill={p.deleteSkillEntry}
          />

          <main className="relative mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-3 sm:px-4">
            <StatusDeltaHint hint={p.statusHint} />
            {/* 实验性群聊徽标：点开群聊设置（换人 / 移出 / 玩法说明） */}
            {groupAuxPersona && groupAuxName ? (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => p.setGroupChatOpen(true)}
                  title="打开群聊设置（换人 / 移出 / 玩法）"
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary shadow-sm transition hover:bg-primary/15 focus-visible:shadow-[var(--focus-ring)]"
                >
                  <Users className="h-3 w-3" />
                  群聊 · {mainPersonaName} + {groupAuxName}
                </button>
              </div>
            ) : null}
            <MessageThread
              messages={p.chatMessages}
              copiedId={p.copiedId}
              onCopy={p.copyPrompt}
              examples={isChat ? [] : p.examples}
              onPickExample={p.applyExample}
              modeHint={
                isChat
                  ? p.activeChatSession
                    ? `当前对话：${p.activeChatSession.title} · ${p.activeChatTemplate.title}`
                    : "先选一个模板或新建对话，再开始聊天"
                  : p.modeMeta.hint
              }
              listEndRef={p.listEndRef}
              scrollApiRef={p.threadScrollApiRef}
              messageFocusRef={p.threadMessageFocusRef}
              isGenerating={p.isGenerating}
              genPhase={p.genPhase}
              isUploading={p.isUploading}
              onEditSend={isChat ? undefined : p.editTurnAndSend}
              onSwitchBranch={isChat ? p.switchChatBranch : p.switchTurnBranch}
              onContinuePlot={isChat ? p.continuePlotWithChoice : undefined}
              onSendChoiceToH3={isChat ? p.sendChoiceToH3 : undefined}
              onSendAssistantToH3={isChat ? p.sendAssistantToH3 : undefined}
              onEditChatSend={isChat ? p.editChatAndSend : undefined}
              onEditAssistantSend={isChat ? p.editAssistantAndSend : undefined}
              onRegenerateChat={isChat ? p.regenerateChatAssistant : undefined}
              onUploadEditImages={p.uploadImagesForUrls}
              onSpeak={(id, text, emotion, speaker) =>
                p.speakMessage(
                  id,
                  text,
                  emotion,
                  // 群聊辅助角色的话用 TA 自己的音色读，主角照旧
                  speaker && groupAuxPersona && speaker === groupAuxName
                    ? groupAuxPersona
                    : p.activeChatSession?.persona,
                )
              }
              onStopSpeak={p.stopSpeaking}
              speakingId={p.speakingMsgId}
              onEditIdentity={() => p.setIdentityDialogOpen(true)}
              onShowGirlStatus={() => openGirlPanel("status")}
              onShowGirlMemory={() => openGirlPanel("memory")}
              onPickSuggestion={isChat ? p.sendTextNow : undefined}
              onRequestSuggestReplies={
                isChat && p.activeChatTemplate?.id === "girlfriend"
                  ? (id) => void p.requestSuggestReplies(id)
                  : undefined
              }
              suggestRepliesBusy={p.suggestRepliesBusy}
              onRetryImage={
                isChat && p.activeChatSessionId
                  ? (messageId) =>
                      p.retryFailedImage(p.activeChatSessionId as string, messageId)
                  : undefined
              }
              onQuoteImage={isChat ? p.quoteChatImage : undefined}
              ttsBusy={p.ttsBusy}
              emptyTitle={isChat ? "开始一段新对话" : undefined}
              emptyBody={
                isChat
                  ? "可自由闲聊，或用「情节推导后续」模板：先描述现有情节，再点选后续走向扩写成画面提示词。每个对话互不干扰；登录后会跟账号同步，换设备也能接着聊。"
                  : undefined
              }
            />
          </main>

          <ComposerBar
            workspace={p.workspace}
            draftText={p.draftText}
            onDraftChange={p.setDraftText}
            placeholder={p.placeholder}
            durationHint={p.durationHint}
            durationChips={p.durationChips}
            onDurationChange={p.setDurationHint}
            selectedModel={p.selectedModel}
            modelGroups={p.modelGroups}
            onModelChange={p.requestModelSwitch}
            promptLanguage={p.promptLanguage}
            onPromptLanguageChange={p.setPromptLanguage}
            onSend={p.sendDraft}
            isGenerating={p.isGenerating}
            isUploading={p.isUploading}
            errorMessage={p.errorMessage}
            attachedImages={p.attachedImages}
            onRemoveImage={p.removeAttachedImage}
            onPickFiles={p.uploadAndAttachFiles}
            onPasteClipboard={() => void p.pasteFromClipboard()}
            onOpenHistory={() => p.setHistoryOpen(true)}
            quotedImageUrl={p.quotedImage?.url ?? null}
            onClearQuote={p.clearQuotedImage}
            slashCommands={p.slashCommands}
            groupMembers={groupMembers}
          />
        </div>
      </div>

      <RefImageHistoryDialog
        open={p.historyOpen}
        onOpenChange={p.setHistoryOpen}
        onPick={p.attachFromHistory}
      />

      <SessionGalleryDialog
        open={p.galleryOpen}
        onOpenChange={p.setGalleryOpen}
        images={p.galleryImages}
        sessionTitle={p.activeChatSession?.title}
        onDelete={p.deleteGalleryImage}
        onToggleFavorite={p.toggleGalleryFavorite}
        onLocate={p.locateGalleryImage}
      />

      <ReleaseNotesDialog
        open={releaseNotesOpen}
        onOpenChange={setReleaseNotesOpen}
        onOpenGuide={() => {
          setReleaseNotesOpen(false)
          setGuideOpen(true)
        }}
      />

      <GuideDialog
        open={guideOpen}
        onOpenChange={setGuideOpen}
        onOpenReleaseNotes={() => {
          setGuideOpen(false)
          setReleaseNotesOpen(true)
        }}
      />

      <SettingsDialog
        open={p.settingsOpen}
        onOpenChange={p.setSettingsOpen}
        onSave={p.saveUserSettings}
        saving={p.settingsSaving}
        saveMessage={p.settingsMessage}
        needsLogin={p.needsRhLogin}
        onLogin={redirectToRhLogin}
        cloudSynced={p.settingsCloudSynced}
        girlfriendProactive={p.girlfriendProactive}
        onGirlfriendProactiveChange={p.setGirlfriendProactive}
        nsfwEnabled={p.nsfwEnabled}
        onNsfwEnabledChange={p.setNsfwEnabled}
        autoPhoto={p.autoPhoto}
        onAutoPhotoChange={p.setAutoPhoto}
        videoEnabled={p.videoEnabled}
        onVideoEnabledChange={p.setVideoEnabled}
        videoModel={p.videoModel}
        videoRatio={p.videoRatio}
        videoDuration={p.videoDuration}
        videoResolution={p.videoResolution}
        onVideoParamsChange={p.setVideoParams}
        autoReasonEnabled={p.autoReasonEnabled}
        onAutoReasonEnabledChange={p.setAutoReason}
        autoReasonMode={p.autoReasonMode}
        onAutoReasonModeChange={p.setAutoReasonMode}
        uploadingContent={p.uploadingContent}
        uploadContentMessage={p.uploadContentMessage}
        onUploadContent={p.uploadUserContentNow}
        apiRoute={p.apiRoute}
        onApiRouteChange={p.setApiRoute}
        rhGlobalEntKey={p.rhGlobalEntKey}
        onRhGlobalEntKeyChange={p.setRhGlobalEntKey}
        rhGlobalCsmKey={p.rhGlobalCsmKey}
        onRhGlobalCsmKeyChange={p.setRhGlobalCsmKey}
        onRhGlobalKeyVerify={p.verifyRhGlobalKey}
        photoEngine={p.photoEngine}
        onPhotoEngineChange={p.setPhotoEngine}
        qwenAspectRatio={p.qwenAspectRatio}
        qwenMegapixels={p.qwenMegapixels}
        qwenRefResolution={p.qwenRefResolution}
        qwenLoras={p.qwenLoras}
        qwenAppMode={p.qwenAppMode}
        kreaAspectRatio={p.kreaAspectRatio}
        onOverseasImageParamsChange={p.setOverseasImageParams}
      />

      <CostConfirmDialog {...p.costConfirm} />
      <UserIdentityDialog
        open={p.identityDialogOpen}
        onOpenChange={p.setIdentityDialogOpen}
        identity={p.activeUserIdentity}
        onSave={p.setUserIdentity}
        onClear={() => p.setUserIdentity(null)}
        requireName={!!p.pendingGreetingSessionId}
      />
      <GroupChatDialog
        open={p.groupChatOpen}
        onOpenChange={p.setGroupChatOpen}
        enabled={!!(isGirlfriendSession && p.activeChatSession?.groupChatOn)}
        mainPersonaName={mainPersonaName}
        aux={p.activeChatSession?.groupAux ?? null}
        personas={p.girlfriendPersonas}
        onToggle={p.setGroupChatEnabled}
        onPickAux={p.pickGroupAux}
        onRemoveAux={p.removeGroupAux}
      />
      <GirlStatusDialog
        open={p.girlStatusOpen}
        onOpenChange={p.setGirlStatusOpen}
        initialTab={p.girlPanelTab}
        status={p.activeChatSession?.girlStatus ?? null}
        temperament={detectTemperament(p.activeChatSession?.persona)}
        personaName={p.activeChatSession?.persona?.name}
        memory={p.girlMemoryView}
        memoryAutoTidy={p.memoryAutoTidy}
        onMemoryAutoTidyChange={p.setMemoryAutoTidy}
        onTidyMemoryNow={() => void p.tidyGirlfriendMemoryNow()}
        onMemoryLongTermSave={p.saveMemorySummary}
        memoryTidyBusy={p.memoryTidyBusy}
        memoryTidyMessage={p.memoryTidyMessage}
        onSyncPersona={
          p.activeChatSessionId
            ? () => p.syncSessionPersona(p.activeChatSessionId!)
            : undefined
        }
        personaOutOfDate={
          (() => {
            const sess = p.activeChatSession
            const name = sess?.persona?.name
            if (!name) return false
            const latest = p.girlfriendPersonas.find((x) => x.name === name)
            return !!latest && JSON.stringify(latest) !== JSON.stringify(sess.persona)
          })()
        }
        onChange={(next) => {
          if (p.activeChatSessionId)
            p.updateGirlStatus(p.activeChatSessionId, next)
        }}
      />
      <RefPhotoDialog
        open={p.photoRefOpen}
        onOpenChange={p.setPhotoRefOpen}
        slots={p.refSlotsView}
        onSwitchSlot={p.switchRefSlot}
        onSaveSelection={p.saveRefSlotSelection}
        onRenameSlot={p.renameRefSlot}
        onSetSlotImage={p.setRefSlotImage}
        builtinRefs={
          p.activeChatSession?.persona?.refImageUrl
            ? [
                {
                  url: p.activeChatSession.persona.refImageUrl,
                  label: `${p.activeChatSession.persona.name || "角色"}内置图`,
                },
              ]
            : []
        }
        onPickBuiltin={p.pickBuiltinRef}
        bodyAge={p.activeChatSession?.bodyAge}
        bodyShape={p.activeChatSession?.bodyShape}
        onBodyTypeChange={p.setActiveSessionBodyType}
        photoStyle={p.activeChatSession?.photoStyle}
        onPhotoStyleChange={p.setActiveSessionPhotoStyle}
        photoPromptModel={p.photoPromptModel}
        modelGroups={p.modelGroups}
        onPhotoPromptModelChange={p.setPhotoPromptModel}
      />
      <AdminPanelDialog
        open={adminPanelOpen}
        onOpenChange={setAdminPanelOpen}
        personas={p.girlfriendPersonas}
        onSetPersonaRefImage={p.setPersonaRefImage}
        onCreatePersona={() => {
          setAdminPanelOpen(false)
          navigate("/personas")
        }}
        onAdminUnlocked={p.persistAdminUnlocked}
      />
      <VoiceLabDialog
        open={p.voiceLabOpen}
        onOpenChange={p.setVoiceLabOpen}
        ttsOn={p.ttsOn}
        setTtsOn={p.setTtsOn}
        ttsAuto={p.ttsAuto}
        setTtsAuto={p.setTtsAuto}
        ttsBrowserVoice={p.ttsBrowserVoice}
        setTtsBrowserVoice={p.setTtsBrowserVoice}
        ttsEnNormalize={p.ttsEnNormalize}
        setTtsEnNormalize={p.setTtsEnNormalize}
        ttsSpeed={p.ttsSpeed}
        setTtsSpeed={p.setTtsSpeed}
        ttsHd={p.ttsHd}
        setTtsHd={p.setTtsHd}
        ttsProvider={p.ttsProvider}
        setTtsProvider={p.setTtsProvider}
        customVoiceId={p.customVoiceId}
        customVoiceName={p.customVoiceName}
        cloneBusy={p.cloneBusy}
        voiceMessage={p.voiceMessage}
        clonedVoices={p.clonedVoices}
        onUseVoice={p.useClonedVoice}
        onRenameVoice={p.renameClonedVoice}
        onDeleteVoice={p.deleteClonedVoice}
        onPreview={() =>
          p.speakMessage(
            "__voice_demo__",
            "嗨～我是念念，这个声音你还满意吗？语速和情绪都可以按你的喜好调哦。",
            "happy",
          )
        }
        previewBusy={p.ttsBusy}
        onClone={(file) => void p.cloneVoiceFromFile(file)}
        onUseBuiltin={() => void p.useBuiltinVoice()}
      />

      {/* 切换模型风险确认：同一对话的所有推理环节绑一个模型，换之前先讲清代价 */}
      <Dialog
        open={!!p.modelSwitchTarget}
        onOpenChange={(open) => {
          if (!open) p.cancelModelSwitch()
        }}
      >
        <DialogContent className="max-w-[22rem]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-primary" />
              切换到「{switchTargetLabel}」？
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              当前对话的所有推理环节将统一改用新模型
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
            <li>· 回复、轮前记忆整理、长期记忆、返图提示词跟随切换；参考图的外貌反推固定用同一视觉模型，保证同一张照片的定妆描述永远一致、不随模型变化</li>
            <li>· 各模型的演绎稳定性不同：情绪 / 场景 / 穿着标记格式在「豆包 2.1 Turbo」上验证最稳，换其它模型可能偶尔忘记身份、状态面板更新失灵</li>
            <li>· 「豆包 2.0 Lite」轻量档可能跟不上沉浸式演绎，回复会偏敷衍</li>
            <li>· 速度差异明显：Gemini / Grok 4.3 档更快，深度思考档更慢但更细腻</li>
          </ul>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={p.cancelModelSwitch}>
              保持当前
            </Button>
            <Button size="sm" onClick={p.confirmModelSwitch}>
              确认切换
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
