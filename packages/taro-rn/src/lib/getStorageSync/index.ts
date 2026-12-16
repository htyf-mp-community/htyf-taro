import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const getStorageSync = withHost('getStorageSync', storage.getStorageSync)
