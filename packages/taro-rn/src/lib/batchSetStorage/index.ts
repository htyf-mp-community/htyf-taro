import { withHost } from '../../utils/host'
import { storage } from '../storage'

export const batchSetStorage = withHost('batchSetStorage', storage.batchSetStorage)
