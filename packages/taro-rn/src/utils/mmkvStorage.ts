import { createMMKV, type MMKV } from 'react-native-mmkv'

declare const __APP_DEFINE_APPID__: string

const DEFAULT_MMKV_ID = 'mmkv.default'

const mmkvInstances = new Map<string, MMKV>()
const logInstances = new Map<string, MMKV>()

// A separate root keeps private diagnostics out of both getStorageInfo and
// clearStorage, even if a mini-program happens to use the same storage id.
export function getLogStorage (id: string): MMKV {
  if (!id) throw new Error('Missing appId for log storage')
  let instance = logInstances.get(id)
  if (!instance) {
    const { cacheDirectory } = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy')
    if (!cacheDirectory?.startsWith('file://')) throw new Error('Log directory unavailable')
    const path = decodeURIComponent(cacheDirectory.slice(7)) + 'htyf-mp-logs'
    instance = createMMKV({ id: 'app-' + encodeURIComponent(id), path })
    logInstances.set(id, instance)
  }
  return instance
}

// Consent is private to the host. A mini-program must not be able to
// grant itself a permission with setStorage or forget a denial with clearStorage.
const permissionInstances = new Map<string, MMKV>()
export function getPermissionStorage (appId: string): MMKV {
  if (!appId) throw new Error('Missing appId for permission storage')
  let instance = permissionInstances.get(appId)
  if (!instance) {
    const { documentDirectory } = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy')
    if (!documentDirectory?.startsWith('file://')) throw new Error('Permission directory unavailable')
    const path = decodeURIComponent(documentDirectory.slice(7)) + 'htyf-mp-permissions'
    instance = createMMKV({ id: 'app-' + encodeURIComponent(appId), path })
    permissionInstances.set(appId, instance)
  }
  return instance
}

export function getStorageId (): string {
  // The host binds its SDK per sandbox. Standalone RN has no injected client.
  const client = globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const buildId = typeof __APP_DEFINE_APPID__ === 'string' && __APP_DEFINE_APPID__ !== 'undefined'
    ? __APP_DEFINE_APPID__ : ''
  const id = client?.appId || client?.appid || buildId
  if (client && !id) throw new Error('红糖小程序缺少 appId，无法确定存储空间')
  return id || DEFAULT_MMKV_ID
}

export function getMMKVStorage (id = getStorageId()): MMKV {
  if (!id) throw new Error('Missing appId for storage')
  let instance = mmkvInstances.get(id)
  if (!instance) {
    instance = createMMKV({ id })
    mmkvInstances.set(id, instance)
  }
  return instance
}

export function getStorageCurrentSize (mmkv: MMKV = getMMKVStorage(), keys = mmkv.getAllKeys()): number {
  const size = keys.reduce((prev, key) => {
    const value = mmkv.getString(key)
    return prev + (value ? value.length : 0)
  }, 0)
  return Number((size / 1024).toFixed(2))
}
