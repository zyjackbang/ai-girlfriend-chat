import { useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowDownWideNarrow,
  Download,
  FileJson,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PointAccountMenu } from "@/components/rh/PointAccountMenu"
import { useAdminMode } from "@/lib/adminMode"
import type { PersonasLogic } from "@/pages/Personas/usePersonas"
import { cn } from "@/lib/utils"

/** 管理页顶栏：返回 / 搜索 / 排序 / 导入导出 / 新建（账号入口与聊天页同款） */
export function PersonasTopBar({ p }: { p: PersonasLogic }) {
  const importRef = useRef<HTMLInputElement | null>(null)
  const [importError, setImportError] = useState("")
  // 新建角色是管理员功能：没解锁先弹密码门，解锁后自动继续新建
  const { unlocked: adminUnlocked, unlock } = useAdminMode()
  const [gateOpen, setGateOpen] = useState(false)
  const [gatePwd, setGatePwd] = useState("")
  const [gateError, setGateError] = useState("")

  const requestCreate = () => {
    if (adminUnlocked) {
      p.openCreate()
      return
    }
    setGatePwd("")
    setGateError("")
    setGateOpen(true)
  }

  const submitGate = () => {
    const pwd = gatePwd.trim()
    if (!pwd) {
      setGateError("请输入管理员密码")
      return
    }
    if (!unlock(pwd)) {
      setGateError("密码不对")
      return
    }
    setGateOpen(false)
    p.openCreate()
  }

  return (
    <header className="sticky top-0 z-30 -mx-4 shrink-0 border-b border-border/70 bg-card/90 px-4 py-2 shadow-sm backdrop-blur-md">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={p.goHome}
          aria-label="返回聊天"
          title="返回聊天"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/80 text-foreground shadow-sm transition hover:border-primary/35 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span className="min-w-0 truncate text-sm font-semibold text-foreground sm:text-base">
          角色管理
        </span>
        <span className="ml-auto">
          <PointAccountMenu />
        </span>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <div className="relative min-w-0 flex-1 basis-36">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={p.query}
            onChange={(e) => p.setQuery(e.target.value)}
            placeholder="搜角色名或设定…"
            className="w-full rounded-full border border-border bg-background/80 py-1.5 pl-8 pr-3 text-sm text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground/60 focus:border-primary/50 focus-visible:shadow-[var(--focus-ring)]"
          />
        </div>
        <button
          type="button"
          onClick={p.toggleSort}
          title="切换排序：最新保存 / 按名字（置顶恒排最前）"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/35 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
        >
          {p.sortByName ? "按名字" : "最新"}
          <ArrowDownWideNarrow className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={p.exportAll}
          title="把整个角色库导出为一个 JSON 备份文件"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/35 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
        >
          <Download className="h-3 w-3" />
          全部导出
        </button>
        <button
          type="button"
          onClick={() => importRef.current?.click()}
          title="导入本站角色 JSON、整库备份或酒馆角色卡（JSON/PNG 都能读；PNG 卡面图自动设为头像，内嵌世界书一起带入），同名会覆盖"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm transition hover:border-primary/35 hover:text-primary focus-visible:shadow-[var(--focus-ring)]"
        >
          <FileJson className="h-3 w-3" />
          导入
        </button>
        <input
          ref={importRef}
          type="file"
          accept=".json,.png,application/json,image/png"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (!f) return
            // PNG 卡：图本身设为头像，内嵌世界书等全部信息一起入库
            const r = await p.importPersonaFile(f)
            setImportError(r.error || "")
          }}
        />
        {p.dismissed.length ? (
          <button
            type="button"
            onClick={p.restorePresetPersonas}
            title="把移除掉的内置角色放回角色库第一个卡位（不需要密码）"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs text-primary shadow-sm transition hover:bg-primary/15 focus-visible:shadow-[var(--focus-ring)]"
          >
            <RotateCcw className="h-3 w-3" />
            恢复内置角色
          </button>
        ) : null}
        <button
          type="button"
          onClick={requestCreate}
          title={
            adminUnlocked
              ? "新建一个角色卡"
              : "管理员功能：输管理员密码解锁后才能新建"
          }
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:shadow-[var(--focus-ring)]"
        >
          {adminUnlocked ? (
            <Plus className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5" />
          )}
          新建角色
        </button>
      </div>
      {importError ? (
        <p className="mt-1 text-xs text-destructive">{importError}</p>
      ) : null}
      {p.actionMessage && !p.editorOpen ? (
        <p
          className={cn(
            "mt-1.5 rounded-xl bg-primary/10 px-3 py-1.5 text-xs text-primary",
          )}
        >
          {p.actionMessage}
        </p>
      ) : null}

      <Dialog open={gateOpen} onOpenChange={setGateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" />
              新建角色需要管理员解锁
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              新建角色卡是管理员功能。输入管理员密码解锁后会自动帮你打开新建
              ——解锁跟随账号，之后不用重复输。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <input
              type="password"
              value={gatePwd}
              onChange={(e) => setGatePwd(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitGate()
              }}
              placeholder="输入管理员密码"
              className="h-10 w-full rounded-xl border border-border/70 bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            />
            {gateError ? (
              <p className="text-xs text-destructive">{gateError}</p>
            ) : null}
            <button
              type="button"
              onClick={submitGate}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              解锁并新建角色
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  )
}
