import { Linking, Platform } from 'react-native'
import { invoke } from '../../utils/result'

// Only open the system composer. A successful handoff says nothing about delivery.
export function sendSms (opts: Taro.sendSms.Option = {}) {
  return invoke('sendSms', opts, async () => {
    const { phoneNumber = '', content = '' } = opts
    if (typeof phoneNumber !== 'string' || (phoneNumber && !/^\+?[0-9 ()-]+$/.test(phoneNumber))) {
      throw new Error('invalid phoneNumber')
    }
    if (typeof content !== 'string') throw new Error('invalid content')
    const number = phoneNumber.replace(/[ ()-]/g, '')
    if (phoneNumber && !/^\+?\d+$/.test(number)) throw new Error('invalid phoneNumber')
    const body = content ? (Platform.OS === 'ios' ? '&body=' : '?body=') + encodeURIComponent(content) : ''
    await Linking.openURL('sms:' + number + body)
    return {}
  })
}
