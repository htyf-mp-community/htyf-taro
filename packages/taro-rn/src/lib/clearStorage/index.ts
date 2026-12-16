import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const clearStorage = withHost('clearStorage', storage.clearStorage)
