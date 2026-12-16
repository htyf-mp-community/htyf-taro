import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const batchGetStorage = withHost('batchGetStorage', storage.batchGetStorage)
