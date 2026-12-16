import { withHost } from '../../utils/host'
import { getNativeFuzzyLocation } from './native'

export const getFuzzyLocation = withHost('getFuzzyLocation', (opts: Taro.getFuzzyLocation.Option = {}) => getNativeFuzzyLocation(opts))
