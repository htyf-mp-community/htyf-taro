import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface LivePusherContext {
    getMaxZoom(options?: {
      success?: (result: { maxZoom: string, errMsg: string }) => void
      fail?: (error: { errMsg: string }) => void
      complete?: (result: { errMsg: string }) => void
    }): void
    setZoom(options: LivePusherContext.StartOption & { zoom: number }): void
  }
  namespace LivePlayerContext {
    interface SnapshotOption {
      sourceType?: 'stream' | 'view'
      quality?: 'raw' | 'compressed'
    }
  }
}
