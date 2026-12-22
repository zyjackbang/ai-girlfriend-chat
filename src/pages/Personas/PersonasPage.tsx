import { CostConfirmDialog } from "@/components/rh/CostConfirmDialog"
import { redirectToRhLogin } from "@/lib/rhLogin"
import { PersonaEditor } from "@/components/personas/PersonaEditor"
import { PersonaGrid } from "@/components/personas/PersonaGrid"
import { PersonasTopBar } from "@/components/personas/PersonasTopBar"
import type { usePersonas } from "./usePersonas"

/** 角色管理页：角色库网格 + 编辑面板 + 语音身份绑定 */
export function PersonasPage(p: ReturnType<typeof usePersonas>) {
  const withVoice = p.personas.filter(
    (item) => item.voiceIdentity?.voiceId || item.voiceIdentity?.toneNote,
  ).length
  const pinnedCount = p.personas.filter((item) => item.pinned).length

  return (
    <div className="app-soft-canvas app-page relative flex min-h-0 flex-col overflow-hidden text-foreground">
      {/* 背景装饰层：渐变光斑，呼应聊天页的柔光视觉 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-primary/10 via-secondary/40 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 top-24 h-48 w-48 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none -left-8 bottom-28 absolute h-40 w-40 rounded-full bg-secondary/60 blur-3xl"
      />

      <div className="relative z-10 mx-auto flex h-full min-h-0 w-full max-w-5xl flex-1 flex-col px-4">
        <PersonasTopBar p={p} />

        <main className="min-h-0 flex-1 overflow-y-auto pb-8">
          <section className="animate-in fade-in slide-in-from-bottom-4 pb-4 pt-6 duration-500">
            <p className="text-xs font-medium tracking-widest text-primary">
              她的角色库
            </p>
            <h1 className="title-ink-solid mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              角色管理
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              新建、编辑、置顶、导入导出都在这一页；给每个角色绑定专属音色与气质描述，
              回到聊天页时她会自动用这个角色的人设和声音陪你说话。
            </p>
            <div className="mt-4 inline-flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-card px-4 py-2 text-xs text-muted-foreground shadow-md">
              <span>
                <b className="text-foreground">{p.personas.length}</b> 个角色
              </span>
              <span aria-hidden>·</span>
              <span>
                <b className="text-foreground">{pinnedCount}</b> 个已置顶
              </span>
              <span aria-hidden>·</span>
              <span>
                <b className="text-foreground">{withVoice}</b> 个绑定了语音身份
              </span>
            </div>
          </section>

          {p.needsRhLogin ? (
            <section aria-label="登录提示" className="pb-4">
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 shadow-sm">
                <p className="min-w-0 flex-1 text-xs leading-relaxed text-foreground">
                  克隆音色、试听和角色云同步需要先登录 RunningHub
                  账号，登录后再点一次就好。
                </p>
                <button
                  type="button"
                  onClick={redirectToRhLogin}
                  className="rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:shadow-[var(--focus-ring)]"
                >
                  去登录
                </button>
                <button
                  type="button"
                  onClick={() => p.setNeedsRhLogin(false)}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:text-foreground focus-visible:shadow-[var(--focus-ring)]"
                >
                  知道了
                </button>
              </div>
            </section>
          ) : null}

          {p.editorOpen ? (
            <section aria-label="编辑区" className="pb-4">
              <PersonaEditor p={p} />
            </section>
          ) : null}

          <section aria-label="角色列表">
            <PersonaGrid p={p} />
          </section>
        </main>

        <footer className="shrink-0 border-t border-border/60 py-3 text-center text-xs text-muted-foreground">
          角色库跟着你的账号云同步；未登录时先存本机，登录后自动上云
        </footer>
      </div>

      <CostConfirmDialog {...p.costConfirm} />
    </div>
  )
}
