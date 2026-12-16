import Clipboard from '@react-native-clipboard/clipboard'
import { withHost } from '../../utils/host'
import { invoke } from '../../utils/result'

export const getClipboardData = withHost('getClipboardData', (opts: Taro.getClipboardData.Option = {}) =>
  invoke('getClipboardData', opts, async () => ({ data: await Clipboard.getString() })))
