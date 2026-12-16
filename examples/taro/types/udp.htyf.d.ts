import '@tarojs/taro'

declare module '@tarojs/taro' {
  namespace UDPSocket.send {
    interface Option {
      setBroadcast?: boolean
    }
  }
  namespace UDPSocket.onMessage {
    interface RemoteInfo {
      size: number
    }
  }
  interface UDPSocket {
    bind(port?: number): number
    write(options: UDPSocket.send.Option): void
    offListening(listener?: UDPSocket.onListening.Callback): void
    offMessage(listener?: UDPSocket.onMessage.Callback): void
    offError(listener?: UDPSocket.onError.Callback): void
    offClose(listener?: UDPSocket.onClose.Callback): void
  }
}
