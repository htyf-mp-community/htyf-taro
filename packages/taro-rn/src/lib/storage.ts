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

const prefix = 'htyf:aes-gcm:v1:' // cannot collide with a JSON-encoded plaintext value
type Cipher = { seal(key: string, json: string): Promise<string>, open(key: string, data: string): Promise<string> }
type Store = ReturnType<typeof getMMKVStorage>
// A later synchronous write, removal or clear must invalidate in-flight seals.
const pending = new WeakMap<Store, Map<string, Promise<string>>>()

function encrypted (options: { encrypt?: boolean }) {
  if (options.encrypt !== undefined && typeof options.encrypt !== 'boolean') throw new Error('invalid encrypt option')
  return options.encrypt === true
}

// Taro code resolves its sandbox on every call. SDK instances bind the same format
// to their own application ID, without changing process globals or the legacy store.
export function createStorageApi (store: typeof getMMKVStorage, cipher?: Cipher) {
  function read (key: string) {
    const value = store().getString(checkKey(key))
    if (value?.startsWith(prefix)) throw new Error('encrypted data requires encrypt: true')
    return value === undefined ? undefined : JSON.parse(value)
  }
  function getStorageSync<T = any> (key: string): T | '' {
    const data = read(key)
    return data === undefined ? '' : data
  }
  function setStorageSync (key: string, data: unknown) {
    const mmkv = store()
    mmkv.set(checkKey(key), encode(data))
    pending.get(mmkv)?.delete(key)
  }
  function removeStorageSync (key: string) {
    const mmkv = store()
    mmkv.remove(checkKey(key))
    pending.get(mmkv)?.delete(key)
  }
  function clearStorageSync () {
    const mmkv = store()
    mmkv.clearAll()
    pending.get(mmkv)?.clear()
  }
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
    for (const [key, data] of values) {
      mmkv.set(key, data)
      pending.get(mmkv)?.delete(key)
    }
  }
  return {
    getStorageSync, setStorageSync, removeStorageSync, clearStorageSync, getStorageInfoSync,
    batchGetStorageSync, batchSetStorageSync,
    getStorage<T = any> (opts: Taro.getStorage.Option<T> & { encrypt?: boolean }) {
      return invoke<{ data: T }>('getStorage', opts, async () => {
        if (encrypted(opts)) {
          if (!cipher) throw new Error('encrypted storage not supported')
          const key = checkKey(opts.key)
          const mmkv = store()
          const writing = pending.get(mmkv)?.get(key)
          if (writing) await writing
          const value = mmkv.getString(key)
          if (value === undefined) throw new Error('data not found')
          if (!value.startsWith(prefix)) throw new Error('storage encryption mode mismatch')
          const json = await cipher.open(key, value.slice(prefix.length))
          return { data: JSON.parse(json) as T }
        }
        const data = read(opts.key)
        if (data === undefined) throw new Error('data not found')
        return { data }
      })
    },
    setStorage (opts: Taro.setStorage.Option & { encrypt?: boolean }) {
      return invoke('setStorage', opts, async () => {
        if (!encrypted(opts)) {
          setStorageSync(opts.key, opts.data)
          return {}
        }
        if (!cipher) throw new Error('encrypted storage not supported')
        const key = checkKey(opts.key)
        const mmkv = store()
        const writes = pending.get(mmkv) ?? new Map<string, Promise<string>>()
        pending.set(mmkv, writes)
        const writing = cipher.seal(key, encode(opts.data))
        writes.set(key, writing)
        try {
          const value = await writing
          if (writes.get(key) !== writing) throw new Error('storage write superseded')
          mmkv.set(key, prefix + value)
          return {}
        } finally {
          if (writes.get(key) === writing) writes.delete(key)
        }
      })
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
