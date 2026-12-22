// ─────────────────────────────────────────────────────────────────────────────
// rh_global.pb.js — RunningHub 海外版（www.runninghub.ai）用户自有 Key 代理
//
// 与平台内置 aigc.pb.js / llm.pb.js（平台注入 RH_API_KEY、走平台钱包）不同：
// 每次调用都由前端在 body 里带上用户自己在海外版创建的「消费级会员 Key」，
// 费用按通道扣用户自己的海外美元余额或积分；服务端不保存 Key、不留底。
//
// 路由（全部 POST，body JSON）：
//   /api/rh-global/check            { apiKey }                                  验 Key+积分
//   /api/rh-global/aiapp/nodes      { apiKey, webappId }                        取应用可改节点
//   /api/rh-global/aiapp/run        { apiKey, webappId, nodeInfoList }          运行 AI 应用
//   /api/rh-global/aiapp/upload     { apiKey, imageUrl }                        媒体上传
//   /api/rh-global/poll             { apiKey, taskId }                          统一轮询
//   ── 下面两条用【企业级共享 Key】：标准模型端点平台限定只认企业级 Key ──
//   /api/rh-global/standard/run     { apiKey, endpoint, payload }               标准模型创建任务
//   /api/rh-global/standard/upload  { apiKey, imageUrl }                        标准模型媒体上传
//
// 两把 Key 的分工（2026-11-21 多次实测复核，别凭印象改）：
//   企业级共享 Key（apiType=SHARED）→ 标准模型端点 /openapi/v2/...
//                                     万相3.0 / Seedance 全系 / 豆包 Seedream 图生图
//   消费级会员 Key（apiType=NORMAL）→ AI 应用 /task/openapi/ai-app/run
//                                     Seedream 5 Pro / 万相 2.2 积分版 / Qwen / Krea2
// 消费级 Key 调标准端点必回 1014「标准模型API仅限企业级-共享API Key调用」，与额度多少无关：
// 实测 alibaba/wan-3.0/image-to-video、alibaba/wan-3.0/reference-to-video、
// bytedance/seedance-2.5-flash-global-token/multimodal-video、dola-Seedream-5.5/image-to-image
// 四个端点全部 1014、积分一分未扣。Flash 后续以官方文档为准改用
// bytedance/seedance-2.5-flash-token/multimodal-video（不带 global）。
// 另一个坑：空参数提交会先回 1007 参数缺失（参数校验早于 Key 校验），拿它判断「通道可用」
// 会误判，必须参数齐全地真实提交才验得准。
// 两类 Key 挂同一账号时额度字段一致，但扣费池不同：消费级 AI 应用扣积分；
// 标准模型按账号计费版本与预检币种收费。旧钱包账号必须看美元余额：
// 2026-11-21 实测 Seedream 预检 USD 0.02、estimatedPoint=null，账号有 4 万多积分
// 但美元余额仅 $0.0098 时真实提交回 605，积分不变，任务未创建。
//
// 安全：只外呼 www.runninghub.ai（写死；海外版 Key 在 runninghub.ai 官网创建、
// 积分也在该站充——曾写死 .cn，两域名接口行为一致但账户数据对不上，导致
// 「官网明明有积分，接口却报积分不足 / 查到的积分与官网不符」）；标准端点 /
// AI 应用走白名单；Key 只用于当次外呼；所有错误体统一 { error, message, fingerprint }。
//
// Goja 铁律：每个 routerAdd 回调完全 self-contained，文件顶层不放任何
// var/function（顶层声明在路由回调沙箱里不可见，实测会 RHG_HOST is not defined）。
// ─────────────────────────────────────────────────────────────────────────────

// ── 验 Key + 查积分 ──────────────────────────────────────────────────────────
routerAdd("POST", "/api/rh-global/check", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    if (!key || key.length > 200) {
      return e.json(400, { error: "key_required", message: "请先填写海外版 API Key", fingerprint: "check:nokey" })
    }
    var res = $http.send({
      url: HOST + "/uc/openapi/accountStatus",
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ apikey: key }),
      timeout: 20,
    })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed) {
      return e.json(502, { error: "upstream_bad_response", message: "海外版服务返回无法解析", fingerprint: raw.substring(0, 80) })
    }
    if (parsed.code !== 0) {
      return e.json(200, { ok: false, status: "invalid_key", message: String(parsed.msg || "Key 验证失败").substring(0, 200) })
    }
    var d = parsed.data || {}
    // 两种余额都原样透出：企业级 Key 验证需要同时看美元与积分，
    // 消费级 Key 验证主要看积分；不能把「积分很多」误当成标准模型可付美元订单。
    var respBody = {
      ok: true,
      status: "ready",
      balance: String(d.remainMoney != null ? d.remainMoney : "0"),
      coins: String(d.remainCoins != null ? d.remainCoins : "0"),
      apiType: String(d.apiType || ""),
      wallet: d,
    }
    // 现行积分账单：可用额度统一为积分，字段名以官网接口实际返回为准、多候选名兼容；
    // 拿不到积分字段时前端不展示任何余额数字，改为引导去官网账单页查看
    var pointRaw = null
    if (d.pointBalance != null) pointRaw = d.pointBalance
    else if (d.remainPoint != null) pointRaw = d.remainPoint
    else if (d.remainPoints != null) pointRaw = d.remainPoints
    else if (d.points != null) pointRaw = d.points
    if (pointRaw != null && String(pointRaw) !== "") {
      respBody.points = String(pointRaw)
    }
    if (d.billingVersion != null && String(d.billingVersion) !== "") {
      respBody.billingVersion = String(d.billingVersion).toUpperCase()
    }
    return e.json(200, respBody)
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_check_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})

// ── 企业级：创建标准模型任务 ─────────────────────────────────────────────────
routerAdd("POST", "/api/rh-global/standard/run", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    // 主用参考生视频 reference-to-video（imageUrls 直吃公网 URL，免上传）；
    // 保留 image-to-video 作外链被拒时的兜底（先上传换内部 download_url 再发）。
    // 另放开国内同款 Seedance 多模态视频与豆包 Seedream 图生图：海外站与国内站
    // 是同一套 OpenAPI、端点路径一致，用户切到「海外路线」时用自己的企业级 Key 调。
    // Seedance 2.5 Flash 使用官方文档端点 seedance-2.5-flash-token（不带 global）。
    var ALLOW = {
      "alibaba/wan-3.0/reference-to-video": true,
      "alibaba/wan-3.0/image-to-video": true,
      "bytedance/seedance-2.0-global-fast/multimodal-video": true,
      "bytedance/seedance-2.0-global/multimodal-video": true,
      "bytedance/seedance-2.5-global-token/multimodal-video": true,
      "bytedance/seedance-2.5-flash-token/multimodal-video": true,
      "dola-Seedream-5.5/image-to-image": true,
    }
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    var endpoint = String(body.endpoint || "").trim()
    var payload = body.payload && typeof body.payload === "object" ? body.payload : null
    if (!key) return e.json(400, { error: "key_required", message: "请先在设置里填写企业级 API Key", fingerprint: "std-run:nokey" })
    if (!endpoint || !ALLOW[endpoint]) {
      return e.json(400, { error: "endpoint_not_allowed", message: "不支持的模型端点", fingerprint: endpoint.substring(0, 80) })
    }
    if (!payload) return e.json(400, { error: "payload_required", message: "缺少任务参数", fingerprint: "std-run:nopayload" })
    var res = $http.send({
      url: HOST + "/openapi/v2/" + endpoint,
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      timeout: 60,
    })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed) {
      return e.json(502, { error: "upstream_bad_response", message: "海外版服务返回无法解析：" + raw.substring(0, 150), fingerprint: raw.substring(0, 80) })
    }
    if (!res || res.statusCode < 200 || res.statusCode >= 300) {
      return e.json(502, { error: "upstream_http_error", message: String(parsed.msg || raw).substring(0, 200), fingerprint: ("http" + (res ? res.statusCode : 0)) })
    }
    // 标准模型业务失败时 HTTP 仍为 200，错误在 errorCode/errorMessage 字段、
    // taskId 为空（实测美元余额不足返回 errorCode "605"）；不判出来前端只会看到
    // 「没拿到任务号」，真实原因（余额不足/参数非法/内容审核）被吞掉
    if (!parsed.taskId && parsed.errorCode && String(parsed.errorCode) !== "0") {
      return e.json(502, {
        error: "rhg_business_error",
        upstreamCode: String(parsed.errorCode),
        message: String(parsed.errorMessage || "海外版服务拒绝了这次任务").substring(0, 200),
        fingerprint: ("std-run:code" + parsed.errorCode),
      })
    }
    return e.json(200, parsed)
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_std_run_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})

// ── 企业级：媒体上传（URL → 下载 → multipart 转发），返回 download_url ────────
routerAdd("POST", "/api/rh-global/standard/upload", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    var imageUrl = String(body.imageUrl || "").trim()
    if (!key) return e.json(400, { error: "key_required", message: "请先在设置里填写企业级 API Key", fingerprint: "std-up:nokey" })
    if (!/^https:\/\//.test(imageUrl)) {
      return e.json(400, { error: "invalid_url", message: "只支持 https 图片链接", fingerprint: imageUrl.substring(0, 80) })
    }
    var rhFile = null
    try {
      rhFile = $filesystem.fileFromURL(imageUrl)
    } catch (fetchErr) {
      var fm = String((fetchErr && fetchErr.message) || fetchErr).substring(0, 150)
      return e.json(410, { error: "fetch_failed", message: "参考图下载失败：" + fm, fingerprint: imageUrl.substring(0, 80) })
    }
    if (!rhFile) return e.json(410, { error: "fetch_failed", message: "参考图下载失败", fingerprint: imageUrl.substring(0, 80) })
    var form = new FormData()
    form.append("file", rhFile)
    var res = $http.send({
      url: HOST + "/openapi/v2/media/upload/binary",
      method: "POST",
      headers: { "Authorization": "Bearer " + key },
      body: form,
      timeout: 120,
    })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed || parsed.code !== 0) {
      return e.json(502, { error: "upload_failed", message: String((parsed && parsed.msg) || raw).substring(0, 200), fingerprint: "std-up:fail" })
    }
    var d = parsed.data || {}
    var url = d.download_url || d.downloadUrl || ""
    if (!url) return e.json(502, { error: "upload_bad_response", message: raw.substring(0, 200), fingerprint: "std-up:nourl" })
    return e.json(200, { ok: true, url: String(url) })
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_std_up_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})

// ── 消费级：取 AI 应用可修改节点（apiCallDemo） ──────────────────────────────
routerAdd("POST", "/api/rh-global/aiapp/nodes", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    var ALLOW = {
      "2111446605093482497": "qwen-image-edit",
      "2110558790989910017": "qwen-image-edit-quality",
      "2113198124503511041": "krea2-text-to-image",
      "2011329042733080577": "wan22-image-to-video-points",
      "2075192862748266498": "seedream-v5-pro-image-edit-points",
    }
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    var webappId = String(body.webappId || "").trim()
    if (!key) return e.json(400, { error: "key_required", message: "请先在设置里填写消费级 API Key", fingerprint: "app-nodes:nokey" })
    if (!/^\d{6,}$/.test(webappId) || !ALLOW[webappId]) {
      return e.json(400, { error: "webapp_not_allowed", message: "不支持的 AI 应用", fingerprint: webappId.substring(0, 40) })
    }
    var url = HOST + "/api/webapp/apiCallDemo?apiKey=" + encodeURIComponent(key) + "&webappId=" + encodeURIComponent(webappId)
    var res = $http.send({ url: url, method: "GET", timeout: 30 })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed) {
      return e.json(502, { error: "upstream_bad_response", message: "应用信息返回无法解析：" + raw.substring(0, 150), fingerprint: raw.substring(0, 80) })
    }
    if (parsed.code !== 0) {
      return e.json(502, { error: "aiapp_info_failed", message: String(parsed.msg || "取不到应用参数").substring(0, 200), fingerprint: ("code" + parsed.code) })
    }
    var nodes = (parsed.data && parsed.data.nodeInfoList) || []
    return e.json(200, { ok: true, nodes: nodes })
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_nodes_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})

// ── 消费级：媒体上传（/task/openapi/upload），返回 fileName ──────────────────
routerAdd("POST", "/api/rh-global/aiapp/upload", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    var imageUrl = String(body.imageUrl || "").trim()
    if (!key) return e.json(400, { error: "key_required", message: "请先在设置里填写消费级 API Key", fingerprint: "app-up:nokey" })
    if (!/^https:\/\//.test(imageUrl)) {
      return e.json(400, { error: "invalid_url", message: "只支持 https 图片链接", fingerprint: imageUrl.substring(0, 80) })
    }
    var rhFile = null
    try {
      rhFile = $filesystem.fileFromURL(imageUrl)
    } catch (fetchErr) {
      var fm = String((fetchErr && fetchErr.message) || fetchErr).substring(0, 150)
      return e.json(410, { error: "fetch_failed", message: "参考图下载失败：" + fm, fingerprint: imageUrl.substring(0, 80) })
    }
    if (!rhFile) return e.json(410, { error: "fetch_failed", message: "参考图下载失败", fingerprint: imageUrl.substring(0, 80) })
    var form = new FormData()
    form.append("apiKey", key)
    form.append("fileType", "input")
    form.append("file", rhFile)
    var res = $http.send({
      url: HOST + "/task/openapi/upload",
      method: "POST",
      body: form,
      timeout: 120,
    })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed || parsed.code !== 0 || parsed.msg !== "success") {
      return e.json(502, { error: "upload_failed", message: String((parsed && parsed.msg) || raw).substring(0, 200), fingerprint: "app-up:fail" })
    }
    var fileName = (parsed.data && parsed.data.fileName) || ""
    if (!fileName) return e.json(502, { error: "upload_bad_response", message: raw.substring(0, 200), fingerprint: "app-up:nofile" })
    return e.json(200, { ok: true, fileName: String(fileName) })
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_app_up_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})

// ── 消费级：运行 AI 应用 ─────────────────────────────────────────────────────
routerAdd("POST", "/api/rh-global/aiapp/run", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    var ALLOW = {
      "2111446605093482497": "qwen-image-edit",
      "2110558790989910017": "qwen-image-edit-quality",
      "2113198124503511041": "krea2-text-to-image",
      "2011329042733080577": "wan22-image-to-video-points",
      "2075192862748266498": "seedream-v5-pro-image-edit-points",
    }
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    var webappId = String(body.webappId || "").trim()
    var nodeInfoList = Array.isArray(body.nodeInfoList) ? body.nodeInfoList : null
    if (!key) return e.json(400, { error: "key_required", message: "请先在设置里填写消费级 API Key", fingerprint: "app-run:nokey" })
    if (!/^\d{6,}$/.test(webappId) || !ALLOW[webappId]) {
      return e.json(400, { error: "webapp_not_allowed", message: "不支持的 AI 应用", fingerprint: webappId.substring(0, 40) })
    }
    if (!nodeInfoList || !nodeInfoList.length) {
      return e.json(400, { error: "nodes_required", message: "缺少应用参数节点", fingerprint: "app-run:nonodes" })
    }
    // webappId 是 19 位长整型，超过 JS 安全整数：parseInt 会丢精度导致
    // 「webapp not exists」，海外端接受字符串形式，原样透传
    // 实例规格固定 24G 显存（instanceType=default）；只允许 plus(48G) 或 default
    var instanceType = body.instanceType === "plus" ? "plus" : "default"
    var payload = { apiKey: key, webappId: webappId, nodeInfoList: nodeInfoList, instanceType: instanceType }
    var res = $http.send({
      url: HOST + "/task/openapi/ai-app/run",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      timeout: 60,
    })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed) {
      return e.json(502, { error: "upstream_bad_response", message: "AI 应用返回无法解析：" + raw.substring(0, 150), fingerprint: raw.substring(0, 80) })
    }
    if (parsed.code !== 0) {
      return e.json(502, { error: "aiapp_run_failed", message: String(parsed.msg || raw).substring(0, 200), fingerprint: ("code" + parsed.code) })
    }
    return e.json(200, parsed)
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_app_run_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})

// ── 统一轮询（企业级与消费级任务都走 /openapi/v2/query） ─────────────────────
routerAdd("POST", "/api/rh-global/poll", function (e) {
  try {
    var HOST = "https://www.runninghub.ai"
    var body = e.requestInfo().body || {}
    var key = String(body.apiKey || "").trim()
    var taskId = String(body.taskId || "").trim()
    if (!key) return e.json(400, { error: "key_required", message: "缺少 API Key", fingerprint: "poll:nokey" })
    if (!taskId) return e.json(400, { error: "task_required", message: "缺少任务编号", fingerprint: "poll:notask" })
    var res = $http.send({
      url: HOST + "/openapi/v2/query",
      method: "POST",
      // 该端点只认 Header Bearer，body 带 apiKey 反而报 HEADER_API_KEY_NOT_FOUND
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: taskId }),
      timeout: 30,
    })
    var raw = (res && typeof res.raw === "string") ? res.raw : ""
    var parsed = null
    try { parsed = JSON.parse(raw) } catch (_) { parsed = null }
    if (!parsed) {
      return e.json(502, { error: "upstream_bad_response", message: "轮询返回无法解析", fingerprint: raw.substring(0, 80) })
    }
    return e.json(200, parsed)
  } catch (err) {
    var msg = String((err && err.message) || err).substring(0, 200)
    return e.json(500, { error: "rhg_poll_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
