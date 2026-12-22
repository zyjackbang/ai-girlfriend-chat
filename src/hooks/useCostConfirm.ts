// Canonical billing-confirm wrapper. Any page that calls a paid RHAPI helper
// (callAigcAndPoll / callAiApp(.../run) with a real charge / callLlmWithFallback with a
// paid model) must route that call through `runWithCostConfirm` returned here instead
// of calling the paid helper directly. See vibex_billing_contract.yaml for why this
// exact shape matters: the publish audit treats a call wrapped in
// `runWithCostConfirm(...)` as user-triggered by construction, so using this hook is
// how a normally-developed page passes the audit without any extra onClick plumbing.
//
// Usage:
//   const cc = useCostConfirm()
//   const onGenerateClick = () => {
//     cc.runWithCostConfirm(async () => {
//       await callAigcAndPoll("demo-model", body)
//     }, "预计消耗约 ¥0.76，实际扣费以 RunningHub 为准")
//   }
//   return (
//     <>
//       <button onClick={onGenerateClick}>生成</button>
//       {/* Spread the hook result directly — CostConfirmDialog's prop names are
//           Pick<UseCostConfirmResult, ...>, i.e. they match this hook's fields 1:1.
//           Never hand-name them (open / priceText / onConfirm / onCancel are WRONG
//           and silently pass `undefined`, so the dialog never opens). */}
//       <CostConfirmDialog {...cc} />
//     </>
//   )
//
// Do not add a global "don't remind me" key, and do not fall back to
// `window.confirm`/`alert`/`prompt` — both are explicitly disallowed by the contract.
import { useCallback, useMemo, useRef, useState } from "react"
import { currentVibexAppId, hasCostConfirmedToday, rememberCostConfirmedToday } from "@/lib/costConfirm"

type QueuedConfirm = {
  action: () => void
  priceText: string
  onCancel: (() => void) | null
}

export function useCostConfirm() {
  const appId = useMemo(() => currentVibexAppId(), [])
  const [costConfirmOpen, setCostConfirmOpen] = useState(false)
  const [costConfirmPriceText, setCostConfirmPriceText] = useState("")
  const [dontShowToday, setDontShowToday] = useState(false)
  // 待执行动作队列：一轮交互里可能有多个付费动作接连请求确认（典型：/image 轮
  // 她的回复自动朗读 + 图片提交、/video 轮同理）。旧实现只有单个槽位，后请求
  // 的动作会覆盖先请求的——用户点一次确认只执行最后一个，被覆盖的出图/视频任务
  // 永远不提交（界面上表现为成片预留位一直转圈、后台收不到任务）。改为 FIFO：
  // 每个动作各自弹一次确认，逐个决策，谁都不被静默吞掉。
  const queueRef = useRef<QueuedConfirm[]>([])
  const activeRef = useRef<QueuedConfirm | null>(null)

  const presentHead = useCallback(() => {
    const head = queueRef.current.shift() ?? null
    activeRef.current = head
    if (head) {
      setCostConfirmPriceText(head.priceText)
      setCostConfirmOpen(true)
    } else {
      setCostConfirmOpen(false)
    }
  }, [])

  // Call this from a click/submit handler with the action to run once confirmed.
  // If the user already confirmed today for this app, `action` runs immediately —
  // that is still "user-triggered" because the earlier confirmation itself came from
  // an explicit click, and the suppression is scoped to this app for today only.
  // `onCancel` (optional) fires when the user dismisses the dialog without
  // confirming — callers use it to retract UI they pre-reserved for the action.
  const runWithCostConfirm = useCallback(
    (action: () => void, priceText: string, onCancel?: () => void) => {
      if (hasCostConfirmedToday(appId)) {
        action()
        return
      }
      queueRef.current.push({ action, priceText, onCancel: onCancel ?? null })
      // 已有确认框在展示时只入队，不打断当前项
      if (!activeRef.current) presentHead()
    },
    [appId, presentHead],
  )

  const confirmCostAction = useCallback(() => {
    const active = activeRef.current
    if (!active) return
    const suppress = dontShowToday
    if (suppress) rememberCostConfirmedToday(appId)
    // 勾选「今天不再提醒」：队列里剩余动作全部视为已确认，依次直接执行
    const rest = suppress ? queueRef.current.splice(0) : []
    const hasQueued = queueRef.current.length > 0
    activeRef.current = null
    if (!suppress && hasQueued) {
      // 还有下一项：弹窗保持打开，只换价格文案
      presentHead()
    } else {
      setCostConfirmOpen(false)
    }
    try {
      active.action()
    } catch (err) {
      // 一个动作同步炸掉不能卡死后面排队的动作
      console.warn("[cost-confirm] action threw", err)
    }
    for (const item of rest) {
      try {
        item.action()
      } catch (err) {
        console.warn("[cost-confirm] queued action threw", err)
      }
    }
  }, [appId, dontShowToday, presentHead])

  const cancelCostConfirm = useCallback(() => {
    const active = activeRef.current
    activeRef.current = null
    active?.onCancel?.()
    // 只取消当前这一项；队列里的其他动作继续弹确认（不被连带取消）
    if (queueRef.current.length > 0) {
      presentHead()
    } else {
      setCostConfirmOpen(false)
    }
  }, [presentHead])

  return {
    runWithCostConfirm,
    costConfirmOpen,
    costConfirmPriceText,
    dontShowToday,
    setDontShowToday,
    confirmCostAction,
    cancelCostConfirm,
  }
}

export type UseCostConfirmResult = ReturnType<typeof useCostConfirm>
