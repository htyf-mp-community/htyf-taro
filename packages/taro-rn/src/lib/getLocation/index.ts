import { withHost } from '../../utils/host'
import { getNativeLocation } from './native'

export const getLocation = withHost('getLocation', (opts: Taro.getLocation.Option = {}) => getNativeLocation(opts))
