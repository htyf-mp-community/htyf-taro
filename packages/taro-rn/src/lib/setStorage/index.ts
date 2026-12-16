import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const setStorage = withHost('setStorage', storage.setStorage)
