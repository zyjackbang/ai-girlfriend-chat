/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/prompt_ref_images.pb.js — 业务 collection + REST CRUD 路由 (self-contained)
//
// 由 mcp__rh-pb-hooks__install_business_collection 装. 不要直接 Read+Write 这个文件.
// 业务字段: image_url:text, file_name:text, source:text, note:text, owner_id:text, asset_url:text, asset_key:text
// 路由: list,get,create,update,delete
// list filter 字段: owner_id,source
// list 默认排序: -created

onBootstrap(function (e) {
  e.next()
  try {
    var existing = null
    try { existing = $app.findCollectionByNameOrId("prompt_ref_images") } catch (_) { existing = null }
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
      addField({ name: 'image_url', type: 'text', required: true, max: 2000 })
      addField({ name: 'file_name', type: 'text', max: 500 })
      addField({ name: 'source', type: 'text', max: 80 })
      addField({ name: 'note', type: 'text', max: 500 })
      addField({ name: 'owner_id', type: 'text', required: true, max: 80 })
      addField({ name: 'asset_url', type: 'text', max: 12000 })
      addField({ name: 'asset_key', type: 'text', max: 500 })
      addField({ name: "created", type: "autodate", onCreate: true })
      addField({ name: "updated", type: "autodate", onCreate: true, onUpdate: true })
      if (changed) {
        $app.save(existing)
        try { $app.logger().info("prompt_ref_images collection upgraded") } catch (_) {}
      }
    } else {
      var col = new Collection({
        type: "base",
        name: "prompt_ref_images",
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
          { name: 'image_url', type: 'text', required: true, max: 2000 },
          { name: 'file_name', type: 'text', max: 500 },
          { name: 'source', type: 'text', max: 80 },
          { name: 'note', type: 'text', max: 500 },
          { name: 'owner_id', type: 'text', required: true, max: 80 },
          { name: 'asset_url', type: 'text', max: 12000 },
          { name: 'asset_key', type: 'text', max: 500 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      })
      $app.save(col)
      try { $app.logger().info("prompt_ref_images collection created") } catch (_) {}
    }
  } catch (err) {
    try { $app.logger().error("prompt_ref_images bootstrap: " + String(err && err.message || err)) } catch (_) {}
  }
})

// GET /api/prompt_ref_images?page=1&perPage=50&sort=-created&owner_id=...&source=...
routerAdd("GET", "/api/prompt_ref_images", function (e) {
  function ensureCollLocal() {
    try { return $app.findCollectionByNameOrId("prompt_ref_images") } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "prompt_ref_images",
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: [
          { name: 'image_url', type: 'text', required: true, max: 2000 },
          { name: 'file_name', type: 'text', max: 500 },
          { name: 'source', type: 'text', max: 80 },
          { name: 'note', type: 'text', max: 500 },
          { name: 'owner_id', type: 'text', required: true, max: 80 },
          { name: 'asset_url', type: 'text', max: 12000 },
          { name: 'asset_key', type: 'text', max: 500 },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    })
    $app.save(col)
    return $app.findCollectionByNameOrId("prompt_ref_images")
  }
  try {
    ensureCollLocal()
    var info = e.requestInfo()
    var query = info.query || {}
    var page = parseInt(String(query.page || "1"), 10) || 1
    var perPage = parseInt(String(query.perPage || "50"), 10) || 50
    if (perPage > 200) perPage = 200
    var sort = String(query.sort || "-created")
    var filterParts = []
    var params = {}
    if (query.owner_id !== undefined && query.owner_id !== "") {
      filterParts.push("owner_id = {:owner_id}")
      params.owner_id = String(query.owner_id)
    }
    if (query.source !== undefined && query.source !== "") {
      filterParts.push("source = {:source}")
      params.source = String(query.source)
    }
    var filter = filterParts.length > 0 ? filterParts.join(" && ") : ""
    var records = filter
      ? $app.findRecordsByFilter("prompt_ref_images", filter, sort, perPage, (page - 1) * perPage, params)
      : $app.findRecordsByFilter("prompt_ref_images", "", sort, perPage, (page - 1) * perPage)
    var items = []
    for (var i = 0; i < records.length; i++) {
      items.push(records[i].publicExport())
    }
    return e.json(200, { items: items, page: page, perPage: perPage, totalItems: items.length })
  } catch (err) {
    var msg = String(err && err.message || err)
    try { $app.logger().error("prompt_ref_images list: " + msg) } catch (_) {}
    return e.json(500, { error: "list_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// GET /api/prompt_ref_images/{id}
routerAdd("GET", "/api/prompt_ref_images/{id}", function (e) {
  try {
    var id = e.request.pathValue("id")
    if (!id) return e.json(400, { error: "id_required" })
    var rec = null
    try { rec = $app.findRecordById("prompt_ref_images", id) } catch (_) { rec = null }
    if (!rec) return e.json(404, { error: "not_found" })
    return e.json(200, rec.publicExport())
  } catch (err) {
    var msg = String(err && err.message || err)
    return e.json(500, { error: "get_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// POST /api/prompt_ref_images  body 字段: image_url, file_name, source, note, owner_id, asset_url, asset_key
routerAdd("POST", "/api/prompt_ref_images", function (e) {
  function ensureCollLocal() {
    try { return $app.findCollectionByNameOrId("prompt_ref_images") } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "prompt_ref_images",
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: [
          { name: 'image_url', type: 'text', required: true, max: 2000 },
          { name: 'file_name', type: 'text', max: 500 },
          { name: 'source', type: 'text', max: 80 },
          { name: 'note', type: 'text', max: 500 },
          { name: 'owner_id', type: 'text', required: true, max: 80 },
          { name: 'asset_url', type: 'text', max: 12000 },
          { name: 'asset_key', type: 'text', max: 500 },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    })
    $app.save(col)
    return $app.findCollectionByNameOrId("prompt_ref_images")
  }
  try {
    var coll = ensureCollLocal()
    var body = e.requestInfo().body || {}
    var rec = new Record(coll)
    rec.set("image_url", body.image_url === undefined || body.image_url === null ? "" : String(body.image_url))
    rec.set("file_name", body.file_name === undefined || body.file_name === null ? "" : String(body.file_name))
    rec.set("source", body.source === undefined || body.source === null ? "" : String(body.source))
    rec.set("note", body.note === undefined || body.note === null ? "" : String(body.note))
    rec.set("owner_id", body.owner_id === undefined || body.owner_id === null ? "" : String(body.owner_id))
    rec.set("asset_url", body.asset_url === undefined || body.asset_url === null ? "" : String(body.asset_url))
    rec.set("asset_key", body.asset_key === undefined || body.asset_key === null ? "" : String(body.asset_key))
    $app.save(rec)
    return e.json(200, rec.publicExport())
  } catch (err) {
    var msg = String(err && err.message || err)
    try { $app.logger().error("prompt_ref_images create: " + msg) } catch (_) {}
    return e.json(500, { error: "create_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// PATCH /api/prompt_ref_images/{id}  body 字段同 POST, 只更新 body 里出现的字段
routerAdd("PATCH", "/api/prompt_ref_images/{id}", function (e) {
  try {
    var id = e.request.pathValue("id")
    if (!id) return e.json(400, { error: "id_required" })
    var rec = null
    try { rec = $app.findRecordById("prompt_ref_images", id) } catch (_) { rec = null }
    if (!rec) return e.json(404, { error: "not_found" })
    var body = e.requestInfo().body || {}
    if ("image_url" in body) rec.set("image_url", body.image_url === undefined || body.image_url === null ? "" : String(body.image_url))
    if ("file_name" in body) rec.set("file_name", body.file_name === undefined || body.file_name === null ? "" : String(body.file_name))
    if ("source" in body) rec.set("source", body.source === undefined || body.source === null ? "" : String(body.source))
    if ("note" in body) rec.set("note", body.note === undefined || body.note === null ? "" : String(body.note))
    if ("owner_id" in body) rec.set("owner_id", body.owner_id === undefined || body.owner_id === null ? "" : String(body.owner_id))
    if ("asset_url" in body) rec.set("asset_url", body.asset_url === undefined || body.asset_url === null ? "" : String(body.asset_url))
    if ("asset_key" in body) rec.set("asset_key", body.asset_key === undefined || body.asset_key === null ? "" : String(body.asset_key))
    $app.save(rec)
    return e.json(200, rec.publicExport())
  } catch (err) {
    var msg = String(err && err.message || err)
    return e.json(500, { error: "update_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
// DELETE /api/prompt_ref_images/{id}
routerAdd("DELETE", "/api/prompt_ref_images/{id}", function (e) {
  try {
    var id = e.request.pathValue("id")
    if (!id) return e.json(400, { error: "id_required" })
    var rec = null
    try { rec = $app.findRecordById("prompt_ref_images", id) } catch (_) { rec = null }
    if (!rec) return e.json(404, { error: "not_found" })
    $app.delete(rec)
    return e.json(200, { ok: true })
  } catch (err) {
    var msg = String(err && err.message || err)
    return e.json(500, { error: "delete_failed", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
