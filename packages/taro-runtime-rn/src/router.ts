/**
 * router-rn 接口都改为require 引入， 单页不引用的router
 *
 */
import { appPerformance } from './performance'

let routerObj: any = {}
try {
  routerObj = require('@htyf-mp/taro-router-rn')
} catch (e) {}

// @ts-ignore
function getApi (key) {
  if (!routerObj?.[key]) {
    return () => {
      console.error(`Single page can not support ${key}, if you have multiple pages configured, you can try restart and reset cache`)
    }
  }
  return routerObj?.[key]
}

export const rnNavigationRef = routerObj?.navigationRef ?? null
export const PageProvider = routerObj?.PageProvider ?? null
export const watchTabBarVisibility: typeof import('@htyf-mp/taro-router-rn').watchTabBarVisibility | undefined = routerObj?.watchTabBarVisibility
export const createPageReturn: typeof import('@htyf-mp/taro-router-rn').createPageReturn | undefined = routerObj?.createPageReturn

export const getRouteEventChannel = getApi('getRouteEventChannel')
export const getCurrentRoute = getApi('getCurrentRoute')
export const isTabPage = getApi('isTabPage')

export const createRouter = getApi('createRouter')
export const getInitOptions = getApi('getInitOptions')

export const hideNavigationBarLoading = getApi('hideNavigationBarLoading')
export const hideTabBar = getApi('hideTabBar')
export const hideTabBarRedDot = getApi('hideTabBarRedDot')
// Pass the caller's timeline explicitly. A shared navigator can outlive a sandbox.
function timedRoute (method: Parameters<typeof import('@htyf-mp/taro-router-rn').navigate>[1]) {
  if (typeof routerObj.navigate !== 'function') return getApi(method)
  return (options = {}) => routerObj.navigate(options, method, appPerformance().route)
}
export const navigateBack = timedRoute('navigateBack')
export const navigateTo = timedRoute('navigateTo')
export const redirectTo = timedRoute('redirectTo')
export const reLaunch = timedRoute('reLaunch')
export const switchTab = timedRoute('switchTab')
export const removeTabBarBadge = getApi('removeTabBarBadge')
export const setNavigationBarColor = getApi('setNavigationBarColor')
export const setNavigationBarTitle = getApi('setNavigationBarTitle')
export const setTabBarBadge = getApi('setTabBarBadge')
export const setTabBarItem = getApi('setTabBarItem')
export const setTabBarStyle = getApi('setTabBarStyle')
export const showNavigationBarLoading = getApi('showNavigationBarLoading')
export const showTabBar = getApi('showTabBar')
export const showTabBarRedDot = getApi('showTabBarRedDot')
