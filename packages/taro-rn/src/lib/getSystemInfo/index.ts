import { invoke } from '../../utils/result'
import { getSystemInfoSync } from '../getSystemInfoSync'

export function getSystemInfo (opts: Taro.getSystemInfo.Option = {}) {
  return invoke('getSystemInfo', opts, getSystemInfoSync)
}
