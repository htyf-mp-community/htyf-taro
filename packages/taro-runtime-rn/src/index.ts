export { getPerformance } from './performance'
export { onLazyLoadError, offLazyLoadError, onError, offError, onUnhandledRejection, offUnhandledRejection } from './appErrors'
export {
  getEnterOptionsSync,
  onAppShow,
  offAppShow,
  onAppHide,
  offAppHide,
  onPageNotFound,
  offPageNotFound
} from './appEvents'
export {
  createReactNativeApp,
  getApp,
  getLaunchOptionsSync
} from './app'
export {
  getAppInfo,
  initPxTransform,
  pxTransform
} from './compute'
export {
  Current,
  getCurrentInstance
} from './current'
export * from './emmiter'
export * from './hooks'
export {
  createPageConfig,
  enableAlertBeforeUnload,
  disableAlertBeforeUnload,
  hideHomeButton,
  navigateBack,
  getCameraLocator,
  getVideoLocator,
  getLivePlayerLocator,
  getLivePusherLocator,
  hasMediaWindow,
  getMapLocator,
  getCanvasNode,
  selectedTextRange,
  createAudioContext,
  createSelectorQuery,
  createIntersectionObserver,
  createMediaQueryObserver,
  getCurrentPages,
  getTabBar,
  pageScrollTo,
  setBackgroundColor,
  setBackgroundTextStyle,
  startPullDownRefresh,
  stopPullDownRefresh
} from './page'
export {
  hideNavigationBarLoading,
  hideTabBar,
  hideTabBarRedDot,
  navigateTo,
  redirectTo,
  reLaunch,
  removeTabBarBadge,
  setNavigationBarColor,
  setNavigationBarTitle,
  setTabBarBadge,
  setTabBarItem,
  setTabBarStyle,
  showNavigationBarLoading,
  showTabBar,
  showTabBarRedDot,
  switchTab
} from './router'
export {
  scalePx2dp,
  scaleVu2dp
} from './scale2dp'

export { Map as LocationMap, Video as PreviewVideo } from '@htyf-mp/taro-components-rn'
export { CanvasNode, installCanvasFiles, bufferedContext, type CanvasFiles } from '@htyf-mp/taro-components-rn'
export { openPhoto, PhotoEditor, type Photo, type PhotoEdit } from '@htyf-mp/taro-components-rn'

export { appFonts, installImageReader, type FontRegistry } from '@htyf-mp/taro-components-rn'
export { pageFonts } from './page'
