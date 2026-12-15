import { getMMKVStorage } from '../../utils/mmkvStorage'

export function removeStorageSync (key: string): void {
  getMMKVStorage().remove(key)
}
