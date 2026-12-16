import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const getStorageInfoSync = withHost('getStorageInfoSync', storage.getStorageInfoSync)
