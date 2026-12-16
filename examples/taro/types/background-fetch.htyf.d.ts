import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface TaroStatic {
    getBackgroundFetchToken(options?: getBackgroundFetchToken.Option): Promise<getBackgroundFetchToken.SuccessCallbackResult>
  }
}
