/**
 * 移动端软键盘适配：键盘弹出时「整个页面」向上平移，输入框贴着输入法上沿，
 * 聊天区高度不被压缩、滚动位置不动（顶部 chrome 暂时滑出屏幕外）。
 *
 * 机制：用 visualViewport 算出键盘占高写入 `--kb-inset`，页面根节点
 * （.app-page，恒 100svh 全高）按 `translateY(-kb-inset)` 整页平移。
 * - Android Chrome：viewport meta 用 `interactive-widget=overlays-content`，
 *   键盘只覆盖不压缩布局，与 iOS 走同一条平移路径（旧 resizes-content 方案
 *   会把聊天区挤小，影响操作，已弃用）。
 * - iOS Safari：布局视口本来就不变，Safari 会把聚焦输入框一路顶到屏幕上方，
 *   平移之外还要把文档滚动归零，撤销整页顶高。
 * - 全屏输入弹窗（portal 到 body，不随页面平移）继续用 .app-vh
 *   （高度 = 100svh - kb-inset）自行收缩。
 *
 * 流畅度守卫：
 * - vv scroll/resize 在 iOS 橡皮筋滑动、键盘动画期间每帧都会触发；apply 走 rAF 合帧，
 *   且 inset 值没变化就跳过 CSS 变量写入——每帧写变量会让整页重排，
 *   是键盘弹出过程掉帧卡顿的主要来源。
 */
export function bindMobileKeyboardInset(): () => void {
  if (typeof window === "undefined") return () => {}
  const vv = window.visualViewport
  if (!vv) return () => {}

  let lastInset = -1
  let rafId = 0

  const apply = () => {
    rafId = 0
    // 键盘占高 = 布局视口高 - 可视视口高 - 可视视口偏移。
    // iOS 键盘动画/橡皮筋回收期间 offsetTop 每帧抖几像素，直接跟随会让整页
    // 跟着微抖（"回复乱跳"的观感来源之一）：小于 4px 的变化不驱动平移，
    // 8px 以内一律视为无键盘（吸收回弹残留）
    const raw = Math.max(
      0,
      Math.round(window.innerHeight - vv.height - vv.offsetTop),
    )
    let inset = raw
    if (lastInset >= 0 && Math.abs(raw - lastInset) < 4) inset = lastInset
    if (inset < 8) inset = 0
    if (inset !== lastInset) {
      lastInset = inset
      document.documentElement.style.setProperty("--kb-inset", `${inset}px`)
    }
    // 聚焦后 Safari 会滚动文档露出输入框导致整页被顶高；把滚动归位，
    // 平移量由 --kb-inset 一条通道统一负责，避免两套位移打架
    if (window.scrollY !== 0) window.scrollTo(0, 0)
  }

  // 同一帧内多次 vv 事件只算一次，与浏览器绘制对齐
  const schedule = () => {
    if (rafId) return
    rafId = requestAnimationFrame(apply)
  }

  const onFocusIn = (e: FocusEvent) => {
    const t = e.target as HTMLElement | null
    if (!t) return
    const tag = t.tagName
    if (tag !== "INPUT" && tag !== "TEXTAREA" && !t.isContentEditable) return
    // 键盘弹出动画约 250ms，落定后再校正两次（不同机型动画时长不一）
    window.setTimeout(schedule, 260)
    window.setTimeout(schedule, 600)
  }

  vv.addEventListener("resize", schedule)
  vv.addEventListener("scroll", schedule)
  document.addEventListener("focusin", onFocusIn)
  apply()

  return () => {
    if (rafId) cancelAnimationFrame(rafId)
    vv.removeEventListener("resize", schedule)
    vv.removeEventListener("scroll", schedule)
    document.removeEventListener("focusin", onFocusIn)
  }
}
