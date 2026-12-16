// The example can resolve its own copy of Taro when pnpm peers differ.
import '@tarojs/taro'
import type { ObserveOption } from '@htyf-mp/taro-rn/types/overlay'

declare module '@tarojs/taro' {
  interface PerformanceObserver {
    observe(option: ObserveOption): void
  }
  interface EntryList {
    getEntriesByName(name: string): PerformanceEntry[]
  }
  interface Performance {
    getEntriesByName(name: string): PerformanceEntry[]
    createObserver(callback: (list: EntryList, observer: PerformanceObserver) => void): PerformanceObserver
  }
}
