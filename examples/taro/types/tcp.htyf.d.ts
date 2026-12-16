import '@tarojs/taro'

declare module '@tarojs/taro' {
  namespace TCPSocket.connect {
    interface Option {
      timeout?: number
      enableHttpDNS?: boolean
      httpDNSServiceId?: string
    }
  }
  interface TCPSocket {
    bindWifi(options: { BSSID: string }): void
    onBindWifi(listener: () => void): void
    offBindWifi(listener?: () => void): void
    offConnect(listener?: TCPSocket.onConnect.Callback): void
    offMessage(listener?: TCPSocket.onMessage.Callback): void
    offError(listener?: TCPSocket.onError.Callback): void
    offClose(listener?: TCPSocket.onClose.Callback): void
  }
}
