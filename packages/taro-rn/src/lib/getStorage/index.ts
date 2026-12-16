import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const getStorage = withHost('getStorage', storage.getStorage)
