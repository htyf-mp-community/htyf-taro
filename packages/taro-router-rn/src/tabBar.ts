import { navigationRef } from './rootNavigation'
import { errorHandler, getTabVisible, setTabConfig, successHandler } from './utils/index'
import { BaseOption, CallbackResult, TaroTabBarConfig } from './utils/types'

const globalAny: any = global
const INIT_TABBAR_ICON_CONFIG: TaroTabBarConfig = {
  needAnimate: true,
  tabBarVisible: true,
  tabStyle: {},
  tabItems: {}
}
globalAny.__taroTabBarIconConfig = INIT_TABBAR_ICON_CONFIG

// Custom bars live inside each tab screen. Keep inactive instances mounted, too.
const visibilityListeners = new Set<(visible: boolean) => void>()
export function watchTabBarVisibility (listener: (visible: boolean) => void) {
  visibilityListeners.add(listener)
  listener(getTabVisible() !== false)
  return () => { visibilityListeners.delete(listener) }
}
interface TabBarBadge extends BaseOption {
  index: number
  text?: number | string
}

interface TabBarRedDot extends BaseOption {
  index: number
}

interface TabBarItem extends BaseOption {
  index: number
  text?: string
  iconPath?: string
  selectedIconPath?: string
}

interface TabBarOptions extends BaseOption {
  animation?: boolean
}

interface TabBarStyleOption extends BaseOption {
  backgroundColor?: string
  borderStyle?: 'white' | 'black'
  color?: string
  selectedColor?: string
}

function setTabBarItemConfig (index, obj) {
  const tabBarConfig = globalAny.__taroTabBarIconConfig
  const items = tabBarConfig.tabItems[index] || {}
  tabBarConfig.tabItems[index] = Object.assign({}, items, obj)
  globalAny.__taroTabBarIconConfig = tabBarConfig
}

function changeVisibility (visible: boolean, options: TabBarOptions): Promise<CallbackResult> {
  const { fail, success, complete, animation = true } = options
  const name = visible ? 'showTabBar' : 'hideTabBar'
  try {
    navigationRef.current?.setOptions({ tabBarVisible: visible })
  } catch (error) {
    return errorHandler(fail, complete)({ errMsg: name + ':fail ' + String(error) })
  }
  setTabConfig('tabBarVisible', visible)
  setTabConfig('needAnimate', animation)
  visibilityListeners.forEach(listener => listener(visible))
  return successHandler(success, complete)({ errMsg: name + ':ok' })
}

export function showTabBar (options: TabBarOptions = {}): Promise<CallbackResult> {
  return changeVisibility(true, options)
}

export function hideTabBar (options: TabBarOptions = {}): Promise<CallbackResult> {
  return changeVisibility(false, options)
}

export function showTabBarRedDot (options: TabBarRedDot): Promise<CallbackResult> {
  const { index, fail, success, complete } = options
  let msg
  setTabBarItemConfig(index, { showRedDot: true })
  try {
    navigationRef.current?.setOptions({
      tabBarIcon: null
    })
  } catch (error) {
    msg = error
    return errorHandler(fail, complete)({ errMsg: msg })
  }
  msg = 'showTabBarRedDot:ok'
  return successHandler(success, complete)({ errMsg: msg })
}

export function hideTabBarRedDot (options: TabBarRedDot): Promise<CallbackResult> {
  const { index, fail, success, complete } = options
  let msg
  setTabBarItemConfig(index, { showRedDot: false })
  try {
    navigationRef.current?.setOptions({
      tabBarIcon: null
    })
  } catch (error) {
    msg = error
    return errorHandler(fail, complete)({ errMsg: msg })
  }
  msg = 'hideTabBarRedDot:ok'
  return successHandler(success, complete)({ errMsg: msg })
}

export function setTabBarBadge (options: TabBarBadge): Promise<CallbackResult> {
  const { index, text, complete, fail, success } = options
  let msg
  setTabBarItemConfig(index, { tabBarBadge: text })
  try {
    navigationRef.current?.setOptions({
      tabBarBadge: text
    })
  } catch (error) {
    msg = error
    return errorHandler(fail, complete)({ errMsg: msg })
  }
  msg = 'setTabBarBadge:ok'
  return successHandler(success, complete)({ errMsg: msg })
}

export function removeTabBarBadge (options: TabBarBadge): Promise<CallbackResult> {
  const { index, fail, success, complete } = options
  let msg = ''
  setTabBarItemConfig(index, { tabBarBadge: null })
  try {
    navigationRef.current?.setOptions({
      tabBarBadge: null
    })
  } catch (error) {
    msg = error
    return errorHandler(fail, complete)({ errMsg: msg })
  }
  msg = 'removeTabBarBadge:ok'
  return successHandler(success, complete)({ errMsg: msg })
}

export function setTabBarItem (options: TabBarItem): Promise<CallbackResult> {
  const { fail, complete, success, index, text, iconPath, selectedIconPath } = options
  let msg
  setTabBarItemConfig(index, {
    tabBarLabel: text,
    iconPath: iconPath,
    selectedIconPath: selectedIconPath
  })
  try {
    // 会直接更新当前调用的tab,只是为了触发导航的tabbar的更新
    navigationRef.current?.setOptions({
      tabBarIcon: null
    })
  } catch (error) {
    msg = error
    return errorHandler(fail, complete)({ errMsg: msg })
  }
  msg = 'setTabBarItem:ok'
  return successHandler(success, complete)({ errMsg: msg })
}

export function setTabBarStyle (option: TabBarStyleOption): Promise<CallbackResult> {
  const { backgroundColor, borderStyle, color, selectedColor, fail, success, complete } = option
  let msg
  setTabConfig('tabStyle', { backgroundColor, borderStyle, color, selectedColor })
  try {
    // 设置tabBarIcon 只是为了触发导航的tabbar的更新
    navigationRef.current?.setOptions({
      tabBarIcon: null
    })
  } catch (error) {
    msg = error
    return errorHandler(fail, complete)({ errMsg: msg })
  }
  msg = 'setTabBarStyle:ok'
  return successHandler(success, complete)({ errMsg: msg })
}
