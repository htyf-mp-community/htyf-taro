import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface TaroStatic {
    // Taro 4.3.3 accidentally requires the Alipay-only entityIds in a WeChat request.
    requestSubscribeMessage(option: Omit<requestSubscribeMessage.BaseOption, 'entityIds' | 'thirdTypeAppId'>): Promise<requestSubscribeMessage.SuccessCallbackResult>
    requestSubscribeDeviceMessage(option: requestSubscribeDeviceMessage.Option): Promise<requestSubscribeDeviceMessage.SuccessCallbackResult>
  }
}
