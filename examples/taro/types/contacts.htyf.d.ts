import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface AuthSetting {
    'scope.userFuzzyLocation'?: boolean
    'scope.addPhoneContact'?: boolean
    'scope.addPhoneCalendar'?: boolean
  }
  interface TaroStatic {
    chooseContact(): Promise<chooseContact.SuccessCallbackResult>
    addPhoneCalendar(options: Omit<addPhoneCalendar.Option, 'endTime'> & { endTime?: string | number }): Promise<TaroGeneral.CallbackResult>
    addPhoneRepeatCalendar(options: Omit<addPhoneRepeatCalendar.Option, 'endTime'> & { endTime?: string | number }): Promise<TaroGeneral.CallbackResult>
  }
}
