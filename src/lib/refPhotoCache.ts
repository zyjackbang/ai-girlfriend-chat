/**
 * 返图参考图原文件的本地缓存（IndexedDB）。
 *
 * 背景：参考图上传后拿到的云端下载链接是有时效的，会话里持久化的是链接本身；
 * 几天后再发 /image，出图服务去拉旧链接就会报「文件处理失败，请检查链接」。
 * 所以设置参考图时把原文件也存一份在本地，每次返图前用它重新上传换新链接。
 *
 * 缓存 key 必须按「会话#槽位」隔离（如 "sess123#2"）：此前按会话存一份，
 * 用户在任一槽位上传后，生效槽位即使是别的图（含系统内置图）也会被这份
 * 缓存顶替，导致反推外貌与出图底图串成用户上传的那张。
 *
 * 所有操作静默降级（隐私模式 / 存储满 / 无 IndexedDB 时返回 null 不抛错），
 * 缓存只是加速与兜底手段，丢了不影响主流程（大不了让用户重设一次照片）。
 */

const DB_NAME = "rh_home_refphoto"
const DB_VERSION = 1
const STORE = "photos"

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") {
        resolve(null)
        return
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

/** 存一份参考图原文件（按会话隔离） */
export async function saveRefPhotoBlob(
  sessionId: string,
  blob: Blob,
): Promise<void> {
  if (!sessionId || !blob) return
  try {
    const db = await openDb()
    if (!db) return
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite")
      tx.objectStore(STORE).put(blob, sessionId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    })
    db.close()
  } catch {
    /* 静默降级 */
  }
}

/** 读出参考图原文件；没有缓存或环境不支持时返回 null */
export async function readRefPhotoBlob(
  sessionId: string,
): Promise<Blob | null> {
  if (!sessionId) return null
  try {
    const db = await openDb()
    if (!db) return null
    const blob = await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE, "readonly")
      const req = tx.objectStore(STORE).get(sessionId)
      req.onsuccess = () => resolve((req.result as Blob) || null)
      req.onerror = () => resolve(null)
    })
    db.close()
    return blob
  } catch {
    return null
  }
}

/** 移除参考图时同步清掉本地缓存 */
export async function deleteRefPhotoBlob(sessionId: string): Promise<void> {
  if (!sessionId) return
  try {
    const db = await openDb()
    if (!db) return
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite")
      tx.objectStore(STORE).delete(sessionId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    })
    db.close()
  } catch {
    /* 静默降级 */
  }
}
