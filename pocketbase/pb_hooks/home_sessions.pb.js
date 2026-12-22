/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/home_sessions.pb.js — 业务 collection + REST CRUD 路由 (self-contained)
//
// 由 mcp__rh-pb-hooks__install_business_collection 装. 不要直接 Read+Write 这个文件.
// 业务字段: rh_user_id:text, snapshot:json, client_saved_at:number
// 路由: list,get,create,update,delete
// list filter 字段: rh_user_id
// list 默认排序: -updated

onBootstrap(function (e) {
  e.next()
  try {
    var existing = null
    try { existing = $app.findCollectionByNameOrId("home_sessions") } catch (_) { existing = null }
    if (existing) {
      var changed = false
      function hasField(name) {
        try { return !!existing.fields.getByName(name) } catch (_) {}
        try {
          for (var i = 0; i < existing.fields.length; i++) {
            if (String(existing.fields[i].name) === String(name)) return true
          }
        } catch (_) {}
        return false
      }
      function addField(def) {
        if (hasField(def.name)) return
        try { existing.fields.add(new Field(def)); changed = true } catch (_) {}
      }
      addField({ name: 'rh_user_id', type: 'text', required: true, max: 80 })
      addField({ name: 'snapshot', type: 'json', required: true })
      addField({ name: 'client_saved_at', type: 'number' })
      addField({ name: "created", type: "autodate", onCreate: true })
      addField({ name: "updated", type: "autodate", onCreate: true, onUpdate: true })
      if (changed) {
        $app.save(existing)
        try { $app.logger().info("home_sessions collection upgraded") } catch (_) {}
      }
    } else {
      var col = new Collection({
        type: "base",
        name: "home_sessions",
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
          { name: 'rh_user_id', type: 'text', required: true, max: 80 },
          { name: 'snapshot', type: 'json', required: true },
          { name: 'client_saved_at', type: 'number' },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      })
      $app.save(col)
      try { $app.logger().info("home_sessions collection created") } catch (_) {}
    }
  } catch (err) {
    try { $app.logger().error("home_sessions bootstrap: " + String(err && err.message || err)) } catch (_) {}
  }
})

// GET /api/home_sessions?page=1&perPage=50&sort=-created&rh_user_id=...
routerAdd("GET", "/api/home_sessions", function (e) {
  function ensureCollLocal() {
    try { return $app.findCollectionByNameOrId("home_sessions") } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "home_sessions",
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: [
          { name: 'rh_user_id', type: 'text', required: true, max: 80 },
          { name: 'snapshot', type: 'json', required: true },
          { name: 'client_saved_at', type: 'number' },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    })
    $app.save(col)
    return $app.findCollectionByNameOrId("home_sessions")
  }
  try {
    ensureCollLocal()
    var info = e.requestInfo()
    var query = info.query || {}
    var page = parseInt(String(query.page || "1"), 10) || 1
    var perPage = parseInt(String(query.perPage || "50"), 10) || 50
    if (perPage > 200) perPage = 200
    var sort = String(query.sort || "-updated")
    // brief=1：只回元信息（id/client_saved_at/updated），不含 snapshot。
    // 后台轻量对账用：先探测最新一条有没有变，没变就不拉整包，
    // 避免每 20 秒下载解析数 MB 完整历史（长对话手机发热主因）
    var brief = String(query.brief || "") === "1"
    var filterParts = []
    var params = {}
    if (query.rh_user_id !== undefined && query.rh_user_id !== "") {
      filterParts.push("rh_user_id = {:rh_user_id}")
      params.rh_user_id = String(query.rh_user_id)
    }
    var filter = filterParts.length > 0 ? filterParts.join(" && ") : ""
    var records = filter
      ? $app.findRecordsByFilter("home_sessions", filter, sort, perPage, (page - 1) * perPage, params)
      : $app.findRecordsByFilter("home_sessions", "", sort, perPage, (page - 1) * perPage)
    var items = []
    for (var i = 0; i < records.length; i++) {
      if (brief) {
        items.push({
          id: records[i].id,
          client_saved_at: records[i].get("client_saved_at") || 0,
          updated: records[i].get("updated") || "",
        })
      } else {
        items.push(records[i].publicExport())
      }
    }
    return e.json(200, { items: items, page: page, perPage: perPage, totalItems: items.length })
  } catch (err) {
    var msg = String(err && err.message || err)
    try { $app.logger().error("home_sessions list: " + msg) } catch (_) {}
    return e.json(500, { error: "list_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// GET /api/home_sessions/{id}
routerAdd("GET", "/api/home_sessions/{id}", function (e) {
  try {
    var id = e.request.pathValue("id")
    if (!id) return e.json(400, { error: "id_required" })
    var rec = null
    try { rec = $app.findRecordById("home_sessions", id) } catch (_) { rec = null }
    if (!rec) return e.json(404, { error: "not_found" })
    return e.json(200, rec.publicExport())
  } catch (err) {
    var msg = String(err && err.message || err)
    return e.json(500, { error: "get_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// POST /api/home_sessions  body 字段: rh_user_id, snapshot, client_saved_at
routerAdd("POST", "/api/home_sessions", function (e) {
  function ensureCollLocal() {
    try { return $app.findCollectionByNameOrId("home_sessions") } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "home_sessions",
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: [
          { name: 'rh_user_id', type: 'text', required: true, max: 80 },
          { name: 'snapshot', type: 'json', required: true },
          { name: 'client_saved_at', type: 'number' },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    })
    $app.save(col)
    return $app.findCollectionByNameOrId("home_sessions")
  }
  try {
    var coll = ensureCollLocal()
    var body = e.requestInfo().body || {}
    var rec = new Record(coll)
    rec.set("rh_user_id", body.rh_user_id === undefined || body.rh_user_id === null ? "" : String(body.rh_user_id))
    rec.set("snapshot", body.snapshot)
    rec.set("client_saved_at", (body.client_saved_at === undefined || body.client_saved_at === null) ? 0 : Number(body.client_saved_at))
    $app.save(rec)
    return e.json(200, rec.publicExport())
  } catch (err) {
    var msg = String(err && err.message || err)
    try { $app.logger().error("home_sessions create: " + msg) } catch (_) {}
    return e.json(500, { error: "create_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// PATCH /api/home_sessions/{id}  body 字段同 POST, 只更新 body 里出现的字段
routerAdd("PATCH", "/api/home_sessions/{id}", function (e) {
  try {
    var id = e.request.pathValue("id")
    if (!id) return e.json(400, { error: "id_required" })
    var rec = null
    try { rec = $app.findRecordById("home_sessions", id) } catch (_) { rec = null }
    if (!rec) return e.json(404, { error: "not_found" })
    var body = e.requestInfo().body || {}
    if ("rh_user_id" in body) rec.set("rh_user_id", body.rh_user_id === undefined || body.rh_user_id === null ? "" : String(body.rh_user_id))
    if ("snapshot" in body) rec.set("snapshot", body.snapshot)
    if ("client_saved_at" in body) rec.set("client_saved_at", (body.client_saved_at === undefined || body.client_saved_at === null) ? 0 : Number(body.client_saved_at))
    $app.save(rec)
    return e.json(200, rec.publicExport())
  } catch (err) {
    var msg = String(err && err.message || err)
    return e.json(500, { error: "update_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// DELETE /api/home_sessions/{id}
routerAdd("DELETE", "/api/home_sessions/{id}", function (e) {
  try {
    var id = e.request.pathValue("id")
    if (!id) return e.json(400, { error: "id_required" })
    var rec = null
    try { rec = $app.findRecordById("home_sessions", id) } catch (_) { rec = null }
    if (!rec) return e.json(404, { error: "not_found" })
    $app.delete(rec)
    return e.json(200, { ok: true })
  } catch (err) {
    var msg = String(err && err.message || err)
    return e.json(500, { error: "delete_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
