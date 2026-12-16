import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const clearStorageSync = withHost('clearStorageSync', storage.clearStorageSync)
