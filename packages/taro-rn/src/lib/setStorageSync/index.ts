import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const setStorageSync = withHost('setStorageSync', storage.setStorageSync)
