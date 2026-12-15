import { getMMKVStorage } from '../../utils/mmkvStorage'

export function setStorageSync (key: string, data: unknown): void {
  getMMKVStorage().set(key, JSON.stringify(data))
}
