import { withHost } from '../../utils/host'
import { offNetworkStatusChange as local } from '../network'

export const offNetworkStatusChange = withHost('offNetworkStatusChange', local)
