import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface TaroStatic {
    // The device and group examples are alternatives in the documented API.
    requestDeviceVoIP(option: Omit<requestDeviceVoIP.Option, 'sn' | 'snTicket' | 'modelId' | 'deviceName' | 'groupId' | 'isGroup'> & (
      { isGroup: true, groupId: string } |
      { isGroup?: false, sn: string, snTicket: string, modelId: string, deviceName: string }
    )): Promise<TaroGeneral.CallbackResult>
    getDeviceVoIPList(option?: getDeviceVoIPList.Option): Promise<getDeviceVoIPList.SuccessCallbackResult>
  }
}
