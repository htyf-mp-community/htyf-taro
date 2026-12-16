import { PageConfig } from './types/index'

import type { Component } from 'react'

interface Show {
  onShow?(options?: unknown): void
  onHide?(options?: unknown): void
  componentDidShow?(options?: unknown): void
  componentDidHide?(options?: unknown): void
}

export interface PageLifeCycle extends Show {
  onShareAppMessage?(detail: { from: 'button' | 'menu', target?: object }): unknown
  onSaveExitState?(): { data?: unknown, expireTimeStamp?: number } | undefined
  onAddToFavorites?(detail: { webviewUrl: string }): unknown
  onShareTimeline?(): unknown
  onPullDownRefresh?(): void
  onReachBottom?(): void
  onPageScroll?(obj: { scrollTop: number }): void
  onResize?(options: unknown): void
  onTabItemTap?(obj: { index: string, pagePath: string, text: string }): void
  onReady?(): void
  onLoad?(options: Record<string, unknown>): void
  onUnload?(): void
}

export interface Instance<T = {}> extends Component<T>, PageLifeCycle {
}

export interface PageInstance extends PageLifeCycle {
  exitState?: unknown
  config: PageConfig
  route: string
  options: Record<string, any>
  getTabBar?(): unknown
  getOpenerEventChannel?(): Record<string, any>
  __safeExecute?(lifecycle: keyof Instance, ...args: unknown[]): void
  __isReactComponent: boolean
}

export interface AppInstance extends Show {
  onError?(message: string): void
  onUnhandledRejection?(event: { reason: unknown, promise: Promise<unknown> }): void
  onLaunch?(options?: string): void
  onPageNotFound?(options?: string): void
}
