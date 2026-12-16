import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const removeStorageSync = withHost('removeStorageSync', storage.removeStorageSync)
