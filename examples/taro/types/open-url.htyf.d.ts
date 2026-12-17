import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface TaroStatic {
    openUrl(options: { url: string }): Promise<{ errMsg: string }>
  }
}
