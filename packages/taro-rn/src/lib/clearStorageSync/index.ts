import { getMMKVStorage } from '../../utils/mmkvStorage'

export function clearStorageSync (): void {
  getMMKVStorage().clearAll()
}
