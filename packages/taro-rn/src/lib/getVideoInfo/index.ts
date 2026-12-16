import { withHost } from '../../utils/host'
import { files } from '../file'
import { videoInfo } from '../videoInfo'

export const getVideoInfo = withHost('getVideoInfo', (opts: Taro.getVideoInfo.Option) => videoInfo(opts, files()))
