import { getMMKVStorage } from '../../utils/mmkvStorage'

export function getStorageSync<T = any> (key: string): T | '' {
  const value = getMMKVStorage().getString(key)
  return value === undefined ? '' : JSON.parse(value)
}
