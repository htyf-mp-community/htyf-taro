import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface RewardedVideoAd {
    offLoad(): void
    offError(): void
    offClose(): void
  }
  interface InterstitialAd {
    offLoad(): void
    offError(): void
    offClose(): void
  }
  interface TaroStatic {
    reportEvent(eventId: string): void
  }
}
