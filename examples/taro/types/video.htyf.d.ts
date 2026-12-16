import '@tarojs/taro'

declare module '@tarojs/taro' {
  namespace openVideoEditor {
    interface Option {
      minDuration?: string
      maxDuration?: string
    }
  }
  interface TaroStatic {
    // Taro 4.3.3 declares the enum object where wx accepts its keys.
    joinVoIPChat(option: Omit<joinVoIPChat.Option, 'roomType'> & { roomType?: keyof joinVoIPChat.RoomType }): Promise<joinVoIPChat.SuccessCallbackResult>
    compressVideo(options: Pick<compressVideo.Option, 'src'> & Partial<compressVideo.Option>): Promise<compressVideo.SuccessCallbackResult>
  }
}
