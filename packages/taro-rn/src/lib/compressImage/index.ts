import { withHost } from '../../utils/host'
import { compress } from '../compress'
import { files } from '../file'

export const compressImage = withHost('compressImage', (opts: Taro.compressImage.Option) => compress(opts, files().allowTemp, files().imageSource))
