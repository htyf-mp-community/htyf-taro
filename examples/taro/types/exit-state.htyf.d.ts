import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface PageInstance { exitState?: Record<string, unknown> }
}
