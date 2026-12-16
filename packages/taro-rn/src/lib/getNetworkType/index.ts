import { withHost } from '../../utils/host'
import { getNetworkType as local } from '../network'

export const getNetworkType = withHost('getNetworkType', local)
