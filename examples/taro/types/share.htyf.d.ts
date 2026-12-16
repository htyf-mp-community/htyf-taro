import '@tarojs/taro'

declare module '@tarojs/taro' {
  namespace showShareMenu {
    interface Option { menus?: string[] }
  }
  interface TaroStatic {
    showShareMenu(): Promise<TaroGeneral.CallbackResult>
    offCopyUrl(): void
  }
}
