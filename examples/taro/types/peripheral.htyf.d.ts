import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface BLEPeripheralServer {
    close(option?: BLEPeripheralServer.close.Option): Promise<TaroGeneral.BluetoothError>
    stopAdvertising(option?: BLEPeripheralServer.stopAdvertising.Option): Promise<TaroGeneral.BluetoothError>
  }
  interface TaroStatic {
    createBLEPeripheralServer(option?: createBLEPeripheralServer.Option): Promise<createBLEPeripheralServer.SuccessCallbackResult>
  }
}
