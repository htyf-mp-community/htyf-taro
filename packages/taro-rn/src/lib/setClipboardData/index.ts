import Clipboard from '@react-native-clipboard/clipboard'
import { withHost } from '../../utils/host'
import { invoke } from '../../utils/result'
import { showToast } from '../showModal/toast'

export const setClipboardData = withHost('setClipboardData', (opts: Taro.setClipboardData.Option) =>
  invoke('setClipboardData', opts, () => {
    if (typeof opts?.data !== 'string') throw new Error('parameter error: parameter.data should be String')
    Clipboard.setString(opts.data)
    void showToast({ icon: 'none', title: '内容已复制' }).catch(console.error)
    return { data: opts.data }
  }))
