import '@tarojs/taro'

// Taro 4.3.3 types offBeacon* as error handlers. They accept the same
// listener as onBeacon*, or no listener to clear the single subscription.
declare module '@tarojs/taro' {
  interface TaroStatic {
    offBeaconUpdate(listener?: onBeaconUpdate.Callback): void
    offBeaconServiceChange(listener?: onBeaconServiceChange.Callback): void
  }
}
