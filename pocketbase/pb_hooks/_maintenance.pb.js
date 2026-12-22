// ─────────────────────────────────────────────────────────────────────────────
// _maintenance.pb.js — 运维维护（非业务）：
//   1) 定期清理过期任务记录（llm_jobs / aigc_tasks / 卡死的 running 任务）
//   2) 收缩 PocketBase 自身日志（auxiliary _logs）并尝试 VACUUM 两个库
//   3) 轮转/清理磁盘上的日志文件（logs/ 目录）
//   4) 只读报告路由 GET /api/maintenance/report + 手动触发 POST /api/maintenance/run
//
// 触发机制（按已知坑「pb_hooks 里不用 cronAdd」执行）：
//   - 服务启动（onBootstrap 只置标记，不做任何清理——引导阶段执行清理/存设置
//     会触发底层崩溃，已实测规避）；启动后的首次任务写入或手动触发时补跑，
//     回收存量；
//   - 之后由 llm_jobs / aigc_tasks 的新建事件节流触发：距上次清理 >= 6 小时
//     才真正执行（周期远大于 5 分钟下限）。没有新任务写入时数据也不增长，
//     无需清理，因此事件节流等价于定时且不与前端 poll 抢 GojaVM。
//   - 清理逻辑全部是幂等 DELETE / 日志轮转，重复触发无副作用。
//
// 原则：
//   - 用户内容（home_sessions / user_settings / prompt_ref_images / 收藏或评过分的
//     aigc_tasks）永不删除；只清瞬态轮询结果与过期日志。
//   - 全部步骤独立 try/catch，单步失败不影响其余步骤，更不影响业务写入。
//   - 预览与发布实例共用本脚本（pb_hooks 随发布打包）。
//   - 按 Goja 已知坑：不用文件顶层 const/helper，每个回调内部 self-contained；
//     计数用 DynamicModel + one(model)（裸 one()/all() 会 panic）；
//     文件操作用 $os.readDir/stat/remove/readFile/writeFile/truncate 原生 API。
// ─────────────────────────────────────────────────────────────────────────────

// 启动阶段只置「待补跑」标记，绝不在引导上下文里执行清理
onBootstrap((e) => {
  try { $app.store().set("maintBootPending", true) } catch (_) {}
  return e.next()
})

// 节流触发：任务记录新建时检查距上次清理是否 >= 6 小时（或启动后待补跑）
onRecordCreate((e) => {
  try {
    const INTERVAL_MS = 6 * 60 * 60 * 1000 // 6 小时（远大于 5 分钟下限）
    const nowMs = new Date().getTime()
    let lastMs = 0
    let bootPending = false
    try { lastMs = Number($app.store().get("maintLastRunMs")) || 0 } catch (_) {}
    try { bootPending = Boolean($app.store().get("maintBootPending")) } catch (_) {}
    if (!bootPending && nowMs - lastMs < INTERVAL_MS) return e.next()
    $app.store().set("maintLastRunMs", nowMs)
    try { $app.store().set("maintBootPending", false) } catch (_) {}

    // ── self-contained 清理逻辑（与 manual 路由内为同一份，勿跨回调共享）──
    const KEEP_LLM_JOBS = 500        // llm_jobs 无 created 列，按 rowid 保留最近 N 条
    const AIGC_SUCCESS_DAYS = 30     // aigc_tasks 成功任务保留 30 天
    const AIGC_FAILED_DAYS = 7       // 失败任务保留 7 天
    const AIGC_STUCK_DAYS = 3        // running 超 3 天视为卡死
    const PB_LOG_DAYS = 7            // auxiliary _logs 保留 7 天
    const FILE_LOG_DAYS = 30         // logs/ 下普通文件超 30 天删除
    const FILE_LOG_MAX_MB = 20       // stdout/stderr 超限先转存 .1 再清空
    const LOG_DIRS = ["/workspace/app/logs", "/workspace/pocketbase-bin/logs"]
    const steps = {}
    const cnt = (sql, aux) => {
      try {
        const db = aux ? $app.auxDB() : $app.db()
        const m = new DynamicModel({ c: 0 })
        db.newQuery(sql).one(m)
        return Number(m.c)
      } catch (_) { return -1 }
    }

    try {
      const before = cnt("SELECT COUNT(*) c FROM llm_jobs")
      $app.db().newQuery(
        "DELETE FROM llm_jobs WHERE rowid NOT IN (SELECT rowid FROM llm_jobs ORDER BY rowid DESC LIMIT " + KEEP_LLM_JOBS + ")"
      ).execute()
      steps.llmJobs = { before: before, after: cnt("SELECT COUNT(*) c FROM llm_jobs") }
    } catch (err) { steps.llmJobs = { error: String((err && err.message) || err).slice(0, 300) } }

    try {
      const before = cnt("SELECT COUNT(*) c FROM aigc_tasks")
      $app.db().newQuery(
        "DELETE FROM aigc_tasks WHERE (favorite IS NULL OR favorite = false OR favorite = 0) " +
          "AND (rating IS NULL OR rating = 0) AND (" +
          "(status = 'failed' AND updated < datetime('now','-" + AIGC_FAILED_DAYS + " day')) " +
          "OR (status != 'failed' AND status != 'running' AND updated < datetime('now','-" + AIGC_SUCCESS_DAYS + " day')) " +
          "OR (status = 'running' AND updated < datetime('now','-" + AIGC_STUCK_DAYS + " day')))"
      ).execute()
      steps.aigcTasks = { before: before, after: cnt("SELECT COUNT(*) c FROM aigc_tasks") }
    } catch (err) { steps.aigcTasks = { error: String((err && err.message) || err).slice(0, 300) } }

    try {
      const s = $app.settings()
      if (s && s.logs) { s.logs.maxDays = PB_LOG_DAYS; $app.save(s) }
      steps.logSettings = { ok: true, maxDays: PB_LOG_DAYS }
    } catch (err) { steps.logSettings = { error: String((err && err.message) || err).slice(0, 300) } }
    try {
      const before = cnt("SELECT COUNT(*) c FROM _logs", true)
      $app.auxDB().newQuery("DELETE FROM _logs WHERE created < datetime('now','-" + PB_LOG_DAYS + " day')").execute()
      steps.pbLogs = { before: before, after: cnt("SELECT COUNT(*) c FROM _logs", true) }
    } catch (err) { steps.pbLogs = { error: String((err && err.message) || err).slice(0, 300) } }
    try { $app.db().newQuery("VACUUM").execute(); steps.vacuumMain = { ok: true } }
    catch (err) { steps.vacuumMain = { skipped: String((err && err.message) || err).slice(0, 200) } }
    try { $app.auxDB().newQuery("VACUUM").execute(); steps.vacuumAux = { ok: true } }
    catch (err) { steps.vacuumAux = { skipped: String((err && err.message) || err).slice(0, 200) } }

    // 磁盘日志文件：超期普通文件删除；stdout/stderr 超限先转存 .1 再清空
    try {
      const nowUnix = Math.floor(new Date().getTime() / 1000)
      const fileSummary = []
      for (let i = 0; i < LOG_DIRS.length; i++) {
        const d = LOG_DIRS[i]
        let entries = []
        try { entries = $os.readDir(d) } catch (_) { entries = [] }
        let removed = 0
        let rotated = 0
        for (let j = 0; j < entries.length; j++) {
          const name = String(entries[j].name())
          const path = d + "/" + name
          let info = null
          try { info = entries[j].info() } catch (_) {}
          if (!info) continue
          const isStdLog = name === "stdout.log" || name === "stderr.log"
          if (!isStdLog && nowUnix - info.modTime().unix() > FILE_LOG_DAYS * 86400) {
            try { $os.remove(path); removed++ } catch (_) {}
            continue
          }
          if (isStdLog) {
            let size = -1
            try { size = $os.stat(path).size() } catch (_) {}
            if (size >= FILE_LOG_MAX_MB * 1024 * 1024) {
              try {
                const data = $os.readFile(path)
                $os.writeFile(path + ".1", data) // 转存最近一份再清空
                $os.truncate(path, 0)
                rotated++
              } catch (_) {}
            }
          }
        }
        fileSummary.push({ dir: d, removed: removed, rotated: rotated })
      }
      steps.logFiles = { ok: true, dirs: fileSummary }
    } catch (err) { steps.logFiles = { error: String((err && err.message) || err).slice(0, 300) } }

    // 磁盘水位采样
    try {
      const o = $os.cmd("sh", "-c",
        'df -m / | tail -1 | awk \'{print "root_used_pct="$5" avail_mb="$4}\'; du -sm /workspace/pocketbase-bin/pb_data /workspace/app/logs /workspace/app 2>/dev/null'
      ).output()
      steps.disk = { ok: true, out: toString(o).slice(0, 800) }
    } catch (err) { steps.disk = { ok: false, err: String((err && err.message) || err).slice(0, 300) } }

    $app.store().set("maintLastReport", { ok: true, reason: bootPending ? "boot" : "auto", at: new Date(nowMs).toISOString(), steps: steps })
    $app.logger().info("[maintenance] cleanup done reason=" + (bootPending ? "boot" : "auto"))
  } catch (err) {
    try { $app.logger().error("[maintenance] auto cleanup failed: " + String((err && err.message) || err)) } catch (_) {}
  }
  return e.next()
}, "llm_jobs", "aigc_tasks")

// 只读报告：上次清理结果 + 当前数据量与磁盘水位（不含任何用户内容）
routerAdd("GET", "/api/maintenance/report", (e) => {
  const cnt = (sql, aux) => {
    try {
      const db = aux ? $app.auxDB() : $app.db()
      const m = new DynamicModel({ c: 0 })
      db.newQuery(sql).one(m)
      return Number(m.c)
    } catch (_) { return -1 }
  }
  let disk = { ok: false, err: "unavailable" }
  try {
    const o = $os.cmd("sh", "-c",
      'df -m / | tail -1 | awk \'{print "root_used_pct="$5" avail_mb="$4}\'; du -sm /workspace/pocketbase-bin/pb_data 2>/dev/null | awk \'{print "pb_data_mb="$1}\''
    ).output()
    disk = { ok: true, out: toString(o).slice(0, 800) }
  } catch (err) { disk = { ok: false, err: String((err && err.message) || err).slice(0, 300) } }
  let last = null
  try { last = $app.store().get("maintLastReport") } catch (_) {}
  let bootPending = false
  try { bootPending = Boolean($app.store().get("maintBootPending")) } catch (_) {}
  return e.json(200, {
    ok: true,
    bootPending: bootPending,
    lastCleanup: last || { ok: false, reason: "never-run" },
    current: {
      llmJobs: cnt("SELECT COUNT(*) c FROM llm_jobs"),
      aigcTasks: cnt("SELECT COUNT(*) c FROM aigc_tasks"),
      homeSessions: cnt("SELECT COUNT(*) c FROM home_sessions"),
      pbLogs: cnt("SELECT COUNT(*) c FROM _logs", true),
      disk: disk,
    },
  })
})

// 手动触发一次清理（应急/验证用，逻辑与上面同一份 self-contained 实现）
routerAdd("POST", "/api/maintenance/run", (e) => {
  const nowMs = new Date().getTime()
  $app.store().set("maintLastRunMs", nowMs)
  try { $app.store().set("maintBootPending", false) } catch (_) {}
  const KEEP_LLM_JOBS = 500
  const AIGC_SUCCESS_DAYS = 30
  const AIGC_FAILED_DAYS = 7
  const AIGC_STUCK_DAYS = 3
  const PB_LOG_DAYS = 7
  const FILE_LOG_DAYS = 30
  const FILE_LOG_MAX_MB = 20
  const LOG_DIRS = ["/workspace/app/logs", "/workspace/pocketbase-bin/logs"]
  const steps = {}
  const cnt = (sql, aux) => {
    try {
      const db = aux ? $app.auxDB() : $app.db()
      const m = new DynamicModel({ c: 0 })
      db.newQuery(sql).one(m)
      return Number(m.c)
    } catch (_) { return -1 }
  }

  try {
    const before = cnt("SELECT COUNT(*) c FROM llm_jobs")
    $app.db().newQuery(
      "DELETE FROM llm_jobs WHERE rowid NOT IN (SELECT rowid FROM llm_jobs ORDER BY rowid DESC LIMIT " + KEEP_LLM_JOBS + ")"
    ).execute()
    steps.llmJobs = { before: before, after: cnt("SELECT COUNT(*) c FROM llm_jobs") }
  } catch (err) { steps.llmJobs = { error: String((err && err.message) || err).slice(0, 300) } }

  try {
    const before = cnt("SELECT COUNT(*) c FROM aigc_tasks")
    $app.db().newQuery(
      "DELETE FROM aigc_tasks WHERE (favorite IS NULL OR favorite = false OR favorite = 0) " +
        "AND (rating IS NULL OR rating = 0) AND (" +
        "(status = 'failed' AND updated < datetime('now','-" + AIGC_FAILED_DAYS + " day')) " +
        "OR (status != 'failed' AND status != 'running' AND updated < datetime('now','-" + AIGC_SUCCESS_DAYS + " day')) " +
        "OR (status = 'running' AND updated < datetime('now','-" + AIGC_STUCK_DAYS + " day')))"
    ).execute()
    steps.aigcTasks = { before: before, after: cnt("SELECT COUNT(*) c FROM aigc_tasks") }
  } catch (err) { steps.aigcTasks = { error: String((err && err.message) || err).slice(0, 300) } }

  try {
    const s = $app.settings()
    if (s && s.logs) { s.logs.maxDays = PB_LOG_DAYS; $app.save(s) }
    steps.logSettings = { ok: true, maxDays: PB_LOG_DAYS }
  } catch (err) { steps.logSettings = { error: String((err && err.message) || err).slice(0, 300) } }
  try {
    const before = cnt("SELECT COUNT(*) c FROM _logs", true)
    $app.auxDB().newQuery("DELETE FROM _logs WHERE created < datetime('now','-" + PB_LOG_DAYS + " day')").execute()
    steps.pbLogs = { before: before, after: cnt("SELECT COUNT(*) c FROM _logs", true) }
  } catch (err) { steps.pbLogs = { error: String((err && err.message) || err).slice(0, 300) } }
  try { $app.db().newQuery("VACUUM").execute(); steps.vacuumMain = { ok: true } }
  catch (err) { steps.vacuumMain = { skipped: String((err && err.message) || err).slice(0, 200) } }
  try { $app.auxDB().newQuery("VACUUM").execute(); steps.vacuumAux = { ok: true } }
  catch (err) { steps.vacuumAux = { skipped: String((err && err.message) || err).slice(0, 200) } }

  try {
    const nowUnix = Math.floor(new Date().getTime() / 1000)
    const fileSummary = []
    for (let i = 0; i < LOG_DIRS.length; i++) {
      const d = LOG_DIRS[i]
      let entries = []
      try { entries = $os.readDir(d) } catch (_) { entries = [] }
      let removed = 0
      let rotated = 0
      for (let j = 0; j < entries.length; j++) {
        const name = String(entries[j].name())
        const path = d + "/" + name
        let info = null
        try { info = entries[j].info() } catch (_) {}
        if (!info) continue
        const isStdLog = name === "stdout.log" || name === "stderr.log"
        if (!isStdLog && nowUnix - info.modTime().unix() > FILE_LOG_DAYS * 86400) {
          try { $os.remove(path); removed++ } catch (_) {}
          continue
        }
        if (isStdLog) {
          let size = -1
          try { size = $os.stat(path).size() } catch (_) {}
          if (size >= FILE_LOG_MAX_MB * 1024 * 1024) {
            try {
              const data = $os.readFile(path)
              $os.writeFile(path + ".1", data)
              $os.truncate(path, 0)
              rotated++
            } catch (_) {}
          }
        }
      }
      fileSummary.push({ dir: d, removed: removed, rotated: rotated })
    }
    steps.logFiles = { ok: true, dirs: fileSummary }
  } catch (err) { steps.logFiles = { error: String((err && err.message) || err).slice(0, 300) } }

  try {
    const o = $os.cmd("sh", "-c",
      'df -m / | tail -1 | awk \'{print "root_used_pct="$5" avail_mb="$4}\'; du -sm /workspace/pocketbase-bin/pb_data /workspace/app/logs /workspace/app 2>/dev/null'
    ).output()
    steps.disk = { ok: true, out: toString(o).slice(0, 800) }
  } catch (err) { steps.disk = { ok: false, err: String((err && err.message) || err).slice(0, 300) } }

  const report = { ok: true, reason: "manual", at: new Date(nowMs).toISOString(), steps: steps }
  $app.store().set("maintLastReport", report)
  return e.json(200, { ok: true, report: report })
})
