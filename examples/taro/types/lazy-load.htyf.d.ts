import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface LazyLoadErrorResult {
    type: 'subpackage'
    subpackage: string[]
    errMsg: 'loadSubpackage: timeout' | 'loadSubpackage: fail'
  }
  interface TaroStatic {
    onLazyLoadError(listener: (result: LazyLoadErrorResult) => void, timeout?: number): void
    offLazyLoadError(listener?: (result: LazyLoadErrorResult) => void): void
  }
}
