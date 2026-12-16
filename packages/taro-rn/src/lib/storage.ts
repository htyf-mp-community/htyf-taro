import { getMMKVStorage, getStorageCurrentSize } from '../utils/mmkvStorage'
import { invoke } from '../utils/result'

function checkKey (key: string) {
  if (typeof key !== 'string' || !key.length) throw new Error('invalid storage key')
  return key
}

function encode (data: unknown) {
  const value = JSON.stringify(data)
  if (value === undefined) throw new Error('invalid storage data')
  return value
}

// Taro code resolves its sandbox on every call. SDK instances bind the same format
// to their own application ID, without changing process globals or the legacy store.
export function createStorageApi (store: typeof getMMKVStorage) {
  function read (key: string) {
    const value = store().getString(checkKey(key))
    return value === undefined ? undefined : JSON.parse(value)
  }
  function getStorageSync<T = any> (key: string): T | '' {
    const data = read(key)
    return data === undefined ? '' : data
  }
  function setStorageSync (key: string, data: unknown) {
    store().set(checkKey(key), encode(data))
  }
  function removeStorageSync (key: string) {
    store().remove(checkKey(key))
  }
  function clearStorageSync () { store().clearAll() }
  function getStorageInfoSync () {
    const mmkv = store()
    const keys = mmkv.getAllKeys()
    return { keys, currentSize: getStorageCurrentSize(mmkv, keys), limitSize: Infinity }
  }
  function batchGetStorageSync<T = any> (keyList: string[]): Array<T | ''> {
    return keyList.map(key => getStorageSync<T>(key))
  }
  function batchSetStorageSync (kvList: Taro.batchSetStorage.kv[]) {
    const values = kvList.map(({ key, value }) => [checkKey(key), encode(value)] as const)
    const mmkv = store()
    for (const [key, data] of values) mmkv.set(key, data)
  }
  return {
    getStorageSync, setStorageSync, removeStorageSync, clearStorageSync, getStorageInfoSync,
    batchGetStorageSync, batchSetStorageSync,
    getStorage<T = any> (opts: Taro.getStorage.Option<T>) {
      return invoke<{ data: T }>('getStorage', opts, () => {
        const data = read(opts.key)
        if (data === undefined) throw new Error('data not found')
        return { data }
      })
    },
    setStorage (opts: Taro.setStorage.Option) {
      return invoke('setStorage', opts, () => { setStorageSync(opts.key, opts.data); return {} })
    },
    removeStorage (opts: Taro.removeStorage.Option) {
      return invoke('removeStorage', opts, () => { removeStorageSync(opts.key); return {} })
    },
    clearStorage (opts: Taro.clearStorage.Option = {}) {
      return invoke('clearStorage', opts, () => { clearStorageSync(); return {} })
    },
    getStorageInfo (opts: Taro.getStorageInfo.Option = {}) {
      return invoke('getStorageInfo', opts, getStorageInfoSync)
    },
    batchGetStorage (opts: Taro.batchGetStorage.Option) {
      return invoke('batchGetStorage', opts, () => ({ dataList: batchGetStorageSync(opts.keyList) }))
    },
    batchSetStorage (opts: Taro.batchSetStorage.Option) {
      return invoke('batchSetStorage', opts, () => { batchSetStorageSync(opts.kvList); return {} })
    }
  }
}

export const storage = createStorageApi(getMMKVStorage)
