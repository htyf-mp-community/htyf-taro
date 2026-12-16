import { selectedTextRange } from '@htyf-mp/taro-runtime-rn'
import { invoke } from '../../utils/result'

export function getSelectedTextRange (options?: Parameters<typeof invoke<{ start: number, end: number }>>[1]) {
  return invoke('getSelectedTextRange', options, selectedTextRange)
}
