import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const removeStorage = withHost('removeStorage', storage.removeStorage)
