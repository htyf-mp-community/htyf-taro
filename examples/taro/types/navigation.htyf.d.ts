import '@tarojs/taro'
import type { MiniProgramEvents } from '@htyf-mp/taro-rn/types/overlay'

declare module '@tarojs/taro' {
  namespace navigateToMiniProgram {
    interface Option { noRelaunchIfPathUnchanged?: boolean }
  }
  interface TaroStatic extends MiniProgramEvents {
    restartMiniProgram(options: {
      path: string
      success?(result: { errMsg: string }): void
      fail?(error: { errMsg: string }): void
      complete?(result: { errMsg: string }): void
    }): void
    navigateBackMiniProgram(): ReturnType<TaroStatic['exitMiniProgram']>
  }
}
