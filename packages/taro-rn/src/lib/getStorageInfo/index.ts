import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const getStorageInfo = withHost('getStorageInfo', storage.getStorageInfo)
