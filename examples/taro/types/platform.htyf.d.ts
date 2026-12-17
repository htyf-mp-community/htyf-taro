import type { MiniProgramPlatform } from '@htyf-mp/taro-rn/types/overlay'

declare module '@tarojs/taro' {
  interface MediaContainer {
    extractDataSource(option: { source: string }): Promise<MediaTrack[]>
    export(): Promise<{ tempFilePath: string }>
  }
  interface TaroStatic extends MiniProgramPlatform {}
}
