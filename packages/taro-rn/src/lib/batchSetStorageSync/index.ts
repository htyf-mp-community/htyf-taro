import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const batchSetStorageSync = withHost('batchSetStorageSync', storage.batchSetStorageSync)
