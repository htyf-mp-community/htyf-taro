import '@tarojs/taro'

// Taro 4.3.3 types the callback as a bare string, while its example and
// miniprogram-api-typings expose an event with a state property.
type RecordingListener = (event: { state: 'start' | 'stop' }) => void

declare module '@tarojs/taro' {
  interface TaroStatic {
    onMenuButtonBoundingClientRectWeightChange(listener: (rect: getMenuButtonBoundingClientRect.Rect) => void): void
    offMenuButtonBoundingClientRectWeightChange(listener?: (rect: getMenuButtonBoundingClientRect.Rect) => void): void
    offUserCaptureScreen(): void
    onScreenRecordingStateChanged(listener: RecordingListener): void
    offScreenRecordingStateChanged(listener: RecordingListener): void
  }
}
