// 媒体转存路由：把外部时效性图片链接（如返图出图的 ark TOS 签名链接，24h 过期）
// 服务端拉取后转存到 RH 媒体库，返回公读永久直链（rh-images-switch.xiaoyaoyou.com）。
// 消息里持久化的永远是永久链，后台签名过期不失链；且无 query，前端缩略图参数可叠加。
// self-contained：所有 helper 写在本 routerAdd 回调内部（Goja 跨文件共享会并发污染）。
routerAdd("POST", "/api/media/persist", function (e) {
  function localReadKey(ev) {
    try { var h = ev.requestInfo().headers || {}; var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || ""; if (k) return String(k) } catch (_) {}
    return $os.getenv("RH_API_KEY") || ""
  }
  function localForwardRhHeaders(ev, base) {
    var out = {}
    for (var k in base) { if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k] }
    try {
      var h = ev.requestInfo().headers || {}
      function pick(a, b, c) { return h[a] || h[b] || h[c] || "" }
      var app = pick("x_rh_vibex_app", "X-RH-Vibex-App", "x-rh-vibex-app")
      var tkt = pick("x_rh_vibex_ticket", "X-RH-Vibex-Ticket", "x-rh-vibex-ticket")
      var sig = pick("x_rh_vibex_sign", "X-RH-Vibex-Sign", "x-rh-vibex-sign")
      if (app) out["X-RH-Vibex-App"] = String(app)
      if (tkt) out["X-RH-Vibex-Ticket"] = String(tkt)
      if (sig) out["X-RH-Vibex-Sign"] = String(sig)
    } catch (_) {}
    return out
  }
  function localIsRhAuthErr(raw) {
    var s = String(raw || "")
    return s.indexOf("APIKEY_USER_NOT_FOUND") >= 0 || s.indexOf("APIKEY_INVALID") >= 0 || s.indexOf("TOKEN_INVALID") >= 0
      || s.indexOf("user not exist") >= 0 || s.indexOf('"code":301') >= 0
      || s.indexOf('"errorCode":"806"') >= 0 || s.indexOf('"errorCode":"412"') >= 0
  }
  function localResponseText(res) { return (res && typeof res.raw === "string") ? res.raw : "" }
  function localResponseJson(res) { var raw = localResponseText(res); try { return JSON.parse(raw) } catch (_) { return null } }
  // 带签名 COS 链接 → 公读永久直链（bucket rh-images-switch 公读已实测验证）
  function localPermanentize(u) {
    var m = String(u).match(/^https:\/\/rh-images-switch[^\/]*\.cos\.[^\/]+\/([^?#]+)/)
    if (m) return "https://rh-images-switch.xiaoyaoyou.com/" + m[1]
    return String(u)
  }
  try {
    var body = e.requestInfo().body || {}
    var target = String(body.url || "").trim()
    if (!/^https:\/\//.test(target)) {
      return e.json(400, { error: "invalid_url", message: "只支持 https 图片链接", fingerprint: target.substring(0, 80) })
    }
    // 域名白名单：只转出图产物与 RH 媒体库，防止被当成任意 URL 代理
    // （Goja 无 URL 构造器，用正则取 host）
    var host = ""
    try {
      var hm = target.match(/^https:\/\/([^\/?#]+)/)
      host = hm ? String(hm[1]).toLowerCase() : ""
    } catch (_) { host = "" }
    var allow = ["volces.com", "myqcloud.com", "xiaoyaoyou.com", "runninghub.cn"]
    var hostOk = false
    for (var i = 0; i < allow.length; i++) {
      if (host === allow[i] || host.slice(-(allow[i].length + 1)) === "." + allow[i]) hostOk = true
    }
    if (!hostOk) {
      return e.json(400, { error: "host_not_allowed", message: "该来源不支持转存", fingerprint: host.substring(0, 80) })
    }

    var key = localReadKey(e)
    if (!key) return e.json(412, { error: "rh_login_required", message: "请用右上角按钮登录 RunningHub" })

    // 拉原图：$filesystem.fileFromURL 服务端直接下载为 File（自带 SSRF 防护，公网源可用）
    var rhFile = null
    try {
      rhFile = $filesystem.fileFromURL(target)
    } catch (fetchErr) {
      var fm = String(fetchErr && fetchErr.message || fetchErr)
      // 410（gone）而非 502：源链过期拉不到图是预期内状态，不算服务端故障，
      // 避免预览端把批量补救扫描记成一串运行时 5xx 错误
      return e.json(410, {
        error: "fetch_failed",
        message: "原图拉取失败：" + fm.substring(0, 120),
        fingerprint: target.substring(0, 80),
      })
    }
    if (!rhFile) {
      return e.json(410, { error: "fetch_failed", message: "原图拉取失败", fingerprint: target.substring(0, 80) })
    }

    var form = new FormData()
    form.append("file", rhFile)
    form.append("apiKey", key)
    var res = $http.send({
      url: "https://www.runninghub.cn/openapi/v2/media/upload/binary",
      method: "POST",
      headers: localForwardRhHeaders(e, { "Authorization": "Bearer " + key }),
      body: form,
      timeout: 90,
    })
    var raw = localResponseText(res)
    if (localIsRhAuthErr(raw)) return e.json(412, { error: "rh_login_required", message: "RunningHub 登录态已过期" })
    if (!res || res.statusCode < 200 || res.statusCode >= 300) {
      var em = raw || ("RH HTTP " + (res ? res.statusCode : 0))
      return e.json(502, { error: "rh_upload_failed", message: em, fingerprint: String(em).substring(0, 80) })
    }
    var parsed = localResponseJson(res)
    var data = parsed && parsed.data ? parsed.data : parsed
    var downloadUrl = data && (data.download_url || data.downloadUrl)
    if (!downloadUrl) {
      return e.json(502, { error: "rh_upload_bad_response", message: raw, fingerprint: raw.substring(0, 80) })
    }
    return e.json(200, { ok: true, url: localPermanentize(downloadUrl), download_url: String(downloadUrl) })
  } catch (err) {
    var msg = String(err && err.message || err)
    if (localIsRhAuthErr(msg)) return e.json(412, { error: "rh_login_required", message: "RunningHub 登录态已过期" })
    return e.json(500, { error: "media_persist_error", message: msg, fingerprint: msg.substring(0, 80) })
  }
})
