import { withHost } from '../../utils/host'
import { onNetworkStatusChange as local } from '../network'

export const onNetworkStatusChange = withHost('onNetworkStatusChange', local)
