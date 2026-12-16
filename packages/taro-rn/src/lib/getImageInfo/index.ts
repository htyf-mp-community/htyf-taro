import { withHost } from '../../utils/host'
import { files, downloadFile } from '../file'
import { imageInfo } from '../imageInfo'

export const getImageInfo = withHost('getImageInfo', (option: Taro.getImageInfo.Option) =>
  imageInfo(option, files(), url => downloadFile({ url })))
