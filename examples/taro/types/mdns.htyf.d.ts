import '@tarojs/taro'

declare module '@tarojs/taro' {
  namespace startLocalServiceDiscovery {
    interface Option { serviceType: string }
  }
  interface TaroStatic {
    startLocalServiceDiscovery(options: startLocalServiceDiscovery.Option): Promise<TaroGeneral.CallbackResult>
    stopLocalServiceDiscovery(options?: stopLocalServiceDiscovery.Option): Promise<TaroGeneral.CallbackResult>
    offLocalServiceFound(listener?: onLocalServiceFound.Callback): void
    offLocalServiceLost(listener?: onLocalServiceLost.Callback): void
    offLocalServiceResolveFail(listener?: onLocalServiceResolveFail.Callback): void
    offLocalServiceDiscoveryStop(listener?: onLocalServiceDiscoveryStop.Callback): void
  }
}
