import type Taro from '@tarojs/taro'
import { withHost } from '../../utils/host'
import { files } from '../file'

export const createBufferURL = withHost('createBufferURL', (input: Parameters<typeof Taro.createBufferURL>[0]) => files().api.createBufferURL(input))
