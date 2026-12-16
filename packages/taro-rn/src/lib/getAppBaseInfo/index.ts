import { withHost } from '../../utils/host'
import { getNativeAppBaseInfo } from './native'

export const getAppBaseInfo = withHost('getAppBaseInfo', getNativeAppBaseInfo)
