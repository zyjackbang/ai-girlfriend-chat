import { useEffect, useState } from "react"

/**
 * 管理员模式：全站唯一的固定管理员密码，输对即全局解锁。
 * 解锁状态存在模块级（整个页面共享一份），并用 sessionStorage 持久化——
 * 弹窗关掉重开、刷新页面都保持解锁，直到手动「退出管理员」或关闭标签页。
 * 其他功能要挂管理员解锁：直接 `const { unlocked } = useAdminMode()`，
 * 或非组件场景用 `isAdminUnlocked()` 读取。
 *
 * 密码不写明文：从构建期环境变量 VITE_ADMIN_PASSWORD 读取（本地配在
 * .env.local，该文件已被 .gitignore 排除）；未配置时管理员入口锁定。
 */
const ADMIN_PASSWORD: string =
  (import.meta.env as { VITE_ADMIN_PASSWORD?: string }).VITE_ADMIN_PASSWORD ?? ""
const ADMIN_SESSION_KEY = "rh_gf_admin_unlocked_v1"

function readSessionFlag(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === "1"
  } catch {
    return false
  }
}

let adminUnlockedState = readSessionFlag()
const listeners = new Set<(v: boolean) => void>()

function setAdminState(next: boolean) {
  adminUnlockedState = next
  try {
    if (next) sessionStorage.setItem(ADMIN_SESSION_KEY, "1")
    else sessionStorage.removeItem(ADMIN_SESSION_KEY)
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn(next))
}

/** 校验管理员密码；输对返回 true 并全局解锁，输错返回 false */
export function adminUnlock(password: string): boolean {
  if (!ADMIN_PASSWORD) return false
  if (password.trim() !== ADMIN_PASSWORD) return false
  setAdminState(true)
  return true
}

/** 手动上锁（全局生效，所有挂载管理员模式的功能一起锁回） */
export function adminLock() {
  setAdminState(false)
}

/** 非组件场景读取当前解锁状态 */
export function isAdminUnlocked(): boolean {
  return adminUnlockedState
}

/**
 * 跟随账号的恢复入口：登录账号的设置里记着「已解锁」时直接恢复，不校验密码。
 * 只在设置 hydrate 时调用；用户手动解锁仍走 adminUnlock(密码)。
 */
export function restoreAdminUnlocked(unlocked: boolean) {
  if (unlocked !== adminUnlockedState) setAdminState(unlocked)
}

/** React 侧的订阅入口：解锁状态在所有用到的组件之间同步 */
export function useAdminMode() {
  const [unlocked, setUnlocked] = useState(adminUnlockedState)
  useEffect(() => {
    const fn = (v: boolean) => setUnlocked(v)
    listeners.add(fn)
    // 订阅前可能已被别处解锁/上锁，补一次同步
    setUnlocked(adminUnlockedState)
    return () => {
      listeners.delete(fn)
    }
  }, [])
  return {
    unlocked,
    /** 校验管理员密码，成功返回 true */
    unlock: adminUnlock,
    /** 退出管理员模式（全局上锁） */
    lock: adminLock,
  }
}
