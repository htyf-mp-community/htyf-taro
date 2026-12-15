import { createMMKV, type MMKV } from 'react-native-mmkv'

declare const __APP_DEFINE_APPID__: string

const DEFAULT_MMKV_ID = 'mmkv.default'

const mmkvInstances = new Map<string, MMKV>()

function getStorageId (): string {
  // The host binds its SDK per sandbox. Standalone RN has no injected client.
  const client = globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const buildId = typeof __APP_DEFINE_APPID__ === 'string' && __APP_DEFINE_APPID__ !== 'undefined'
    ? __APP_DEFINE_APPID__ : ''
  const id = client?.appId || client?.appid || buildId
  if (client && !id) throw new Error('红糖小程序缺少 appId，无法确定存储空间')
  return id || DEFAULT_MMKV_ID
}

export function getMMKVStorage (): MMKV {
  const id = getStorageId()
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
