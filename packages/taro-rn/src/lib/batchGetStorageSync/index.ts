import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const batchGetStorageSync = withHost('batchGetStorageSync', storage.batchGetStorageSync)
