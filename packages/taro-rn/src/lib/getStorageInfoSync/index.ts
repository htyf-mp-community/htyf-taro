import { getMMKVStorage, getStorageCurrentSize } from '../../utils/mmkvStorage'

export function getStorageInfoSync () {
  const mmkv = getMMKVStorage()
  const keys = mmkv.getAllKeys()
  return { keys, currentSize: getStorageCurrentSize(mmkv, keys), limitSize: Infinity }
}
