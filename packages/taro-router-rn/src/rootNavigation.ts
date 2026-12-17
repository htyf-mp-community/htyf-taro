// RootNavigation.js
import { CommonActions, NavigationContainerRef, StackActions } from '@react-navigation/native'
import { camelCase } from 'lodash'
import * as React from 'react'
import { containerPush } from './openContainer'

import { getTabBarPages, handleUrl, resolvePageUrl, updateCurrentJumpUrl } from './utils/index'
import { BaseOption, CallbackResult } from './utils/types'

type NavigateMethod = 'navigateTo' | 'redirectTo' | 'navigateBack' | 'switchTab' | 'reLaunch'

interface NavigateOption extends BaseOption {
  url: string
  events?: Record<string, any>
}

interface NavigateBackOption extends BaseOption {
  delta?: number
}

// @ts-expect-error navigationRef is not parametrized correctly
interface NavigateRef extends NavigationContainerRef<ReactNavigation.RootParamList> {
  setOptions: (obj: any) => void
  navigateConfig: (obj: any) => void
}

let routeEvtChannel

export const navigationRef = React.createRef<NavigateRef>()

// Only user-initiated back actions show the page prompt. The symbol survives
// React Navigation's action copies without adding fields to route parameters.
const fromAPI = Symbol('taro navigation')
function programmatic<T extends { type: string }> (action: T) {
  return { ...action, [fromAPI]: true }
}
export function isUserBack (action: { type: string }) {
  return !(fromAPI in action) && ['GO_BACK', 'POP', 'POP_TO_TOP', 'POP_TO'].includes(action.type)
}

export function navigateTo (option: NavigateOption): Promise<CallbackResult> {
  return navigate(option, 'navigateTo')
}

export function redirectTo (option: NavigateOption): Promise<CallbackResult> {
  return navigate(option, 'redirectTo')
}

export function navigateBack (option: NavigateBackOption = {}): Promise<CallbackResult> {
  return navigate(option, 'navigateBack')
}

export function switchTab (option: NavigateOption): Promise<CallbackResult> {
  return navigate(option, 'switchTab')
}

export function reLaunch (option: NavigateOption): Promise<CallbackResult> {
  return navigate(option, 'reLaunch')
}

let onPageNotFound: ((options: { path: string, query: object }) => void) | undefined

export function setPageNotFoundHandler (handler: typeof onPageNotFound) {
  onPageNotFound = handler
}

export function navigate (
  option: NavigateOption | NavigateBackOption, method: NavigateMethod,
  record?: (method: NavigateMethod, path: string, started: number) => void
): Promise<CallbackResult> {
  const started = Date.now()
  const { success, complete, fail } = option || {}
  let errMsg = ''
  let destination: string | undefined
  try {
    const nav = navigationRef.current
    if (!nav || !nav.isReady()) throw new Error('navigation is not ready')
    const state = nav.getRootState()
    if (method === 'navigateBack') {
      const delta = (option as NavigateBackOption).delta ?? 1
      if (!Number.isInteger(delta) || delta < 1) throw new Error('delta must be a positive integer')
      if (state.index === 0) throw new Error('cannot navigate back at first page.')
      const previous = state.routes[Math.max(0, state.index - delta)]
      destination = previous?.name === 'tabNav'
        ? previous.state?.routes[previous.state.index ?? 0]?.name
        : previous?.name
      nav.dispatch(programmatic(StackActions.pop(Math.min(delta, state.index))))
    } else {
      const path = (option as NavigateOption)?.url
      if (!path || typeof path !== 'string') throw new Error('url is required')
      const current: { name: string, key?: string } | undefined = nav.getCurrentRoute()
      const target = resolvePageUrl(path, current?.name)
      if (!target) {
        onPageNotFound?.({ path, query: handleUrl(path).params })
        throw new Error('page not found: ' + path)
      }
      const { pageName, params } = target
      destination = pageName
      const tab = getTabBarPages().includes(pageName)
      if (method === 'switchTab' && !tab) throw new Error('target is not a tabBar page')
      if (tab && (method === 'navigateTo' || method === 'redirectTo')) {
        throw new Error('use switchTab to open a tabBar page')
      }
      updateCurrentJumpUrl(path)
      // query-string returns a null-prototype object. The JS stack header
      // stringifies nested tab params when building the back link.
      const tabParams = tab ? { screen: pageName, params: { ...params } } : undefined
      if (method === 'navigateTo') {
        nav.dispatch(containerPush(StackActions.push(pageName, params), current?.key))
      } else if (method === 'redirectTo') {
        nav.dispatch(StackActions.replace(pageName, params))
      } else if (method === 'switchTab' && state.routes[0]?.name === 'tabNav') {
        if (state.index > 0) nav.dispatch(programmatic(StackActions.popToTop()))
        nav.dispatch(CommonActions.navigate('tabNav', tabParams))
      } else {
        const route = tab ? { name: 'tabNav', params: tabParams } : { name: pageName, params }
        nav.dispatch(CommonActions.reset({ index: 0, routes: [route] }))
      }
    }
  } catch (error) {
    errMsg = `${method}:fail ${error instanceof Error ? error.message : String(error)}`
  }

  if (!errMsg && record && destination) {
    const pages = (global as any).__taroAppConfig?.pageList
    const page = pages?.find((item: { name: string }) => item.name === destination)
    if (page?.pagePath) record(method, page.pagePath.replace(/^\//, ''), started)
  }
  return new Promise((resolve, reject) => {
    if (errMsg) {
      fail?.({ errMsg })
      complete?.({ errMsg })
      reject(Object.assign(new Error(errMsg), { errMsg }))
    } else {
      const msg: CallbackResult = { errMsg: `${method}:ok` }
      if (method === 'navigateTo' && routeEvtChannel) {
        routeEvtChannel.addEvents((option as NavigateOption).events)
        msg.eventChannel = routeEvtChannel
      }
      success?.(msg)
      complete?.(msg)
      resolve(msg)
    }
  })
}

export function isTabPage (path = ''): boolean {
  const tabPages = getTabBarPages()
  let pageName = ''
  if (path) {
    pageName = camelCase((path.startsWith('/') ? path : `/${path}`).split('?')[0])
  } else {
    const route: Record<string, any> = navigationRef.current?.getCurrentRoute() || {}
    pageName = route?.name || ''
  }
  return tabPages.indexOf(pageName) !== -1
}

export function getCurrentRoute () {
  const routeState = navigationRef.current?.getRootState()
  const routes = routeState?.routes
  const routeKeys: string[] = []
  if (routes) {
    routes.forEach(item => {
      if (item.name === 'tabNav') {
        const index = item.state?.index ?? 0
        const tabRoutes: Record<string, any>[] = item.state?.routes ?? []
        tabRoutes?.[index] && routeKeys.push(tabRoutes[index].key)
      } else {
        routeKeys.push(item.key)
      }
    })
  }
  return routeKeys
}

export const getRouteEventChannel = (routeChannel) => {
  routeEvtChannel = routeChannel
}
