import { camelCase } from 'lodash'
import queryString from 'query-string'

import { CallbackResult, OptionsFunc, TaroTabBarConfig } from './types'

const globalAny: any = global

export function isUrl (str: string): boolean {
  const protocolAndDomainRE = /^(?:\w+:)?\/\/(\S+)$/

  const localhostDomainRE = /^localhost[:?\d]*(?:[^:?\d]\S*)?$/
  const nonLocalhostDomainRE = /^[^\s.]+\.\S{2,}$/
  if (typeof str !== 'string') {
    return false
  }

  const match = str.match(protocolAndDomainRE)
  if (!match) {
    return false
  }

  const everythingAfterProtocol = match[1]
  if (!everythingAfterProtocol) {
    return false
  }

  if (localhostDomainRE.test(everythingAfterProtocol) ||
        nonLocalhostDomainRE.test(everythingAfterProtocol)) {
    return true
  }

  return false
}

export function isFunction (o: unknown): o is (...args: any[]) => any {
  return typeof o === 'function'
}

export function isEmptyObject (obj: any): boolean {
  if (obj == null) {
    return true
  }
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      return false
    }
  }
  return true
}

export function successHandler (success: OptionsFunc | undefined, complete: OptionsFunc | undefined): any {
  return function (res: CallbackResult) {
    success && isFunction(success) && success(res)
    complete && isFunction(complete) && complete(res)
    return Promise.resolve(res)
  }
}

export function errorHandler (fail: OptionsFunc | undefined, complete: OptionsFunc | undefined): any {
  return function (res: CallbackResult) {
    fail && isFunction(fail) && fail(res)
    complete && isFunction(complete) && complete(res)
    return Promise.reject(res)
  }
}

export function getTabItemConfig (index: number, key: string): any {
  const _taroTabBarIconConfig = globalAny.__taroTabBarIconConfig as TaroTabBarConfig
  const _taroTabItems = _taroTabBarIconConfig.tabItems
  return _taroTabItems[index] && _taroTabItems[index][key]
}

export function getTabConfig (key: string): any {
  const _taroTabBarIconConfig = globalAny.__taroTabBarIconConfig as TaroTabBarConfig
  return _taroTabBarIconConfig[key]
}

export function setTabConfig (key: string, value: unknown) {
  const tabBarConfig = globalAny.__taroTabBarIconConfig
  tabBarConfig[key] = value
  globalAny.__taroTabBarIconConfig = tabBarConfig
}

export function getTabVisible (): boolean {
  return getTabConfig('tabBarVisible')
}

export function getDefaultTabItem (index: number): Record<string, unknown> {
  const _taroAppConfig = globalAny.__taroAppConfig || {}
  const tabBar = _taroAppConfig?.appConfig?.tabBar || []
  return tabBar?.list[index] || {}
}

// camelCase之后的页面
export function getTabBarPages (): string[] {
  const tabBar = globalAny.__taroAppConfig?.appConfig?.tabBar || {}
  if (isEmptyObject(tabBar)) return []
  const pages: string[] = []
  tabBar?.list.forEach((item: { pagePath: string }) => {
    const path = item.pagePath.startsWith('/') ? item.pagePath : `/${item.pagePath}`
    pages.push(camelCase(path))
  })
  return pages
}

export function resolvePageUrl (url: string, currentName?: string) {
  const pages: { pagePath: string, name: string }[] = globalAny.__taroAppConfig?.pageList || []
  const { url: path, query: params } = queryString.parseUrl(url)
  const exact = pages.find(page => page.pagePath === (path.startsWith('/') ? path : '/' + path))
  if (exact) return { pageName: exact.name, params }
  if (!path.startsWith('/')) {
    const current = pages.find(page => page.name === currentName)
    if (current) {
      const parts = current.pagePath.split('/').filter(Boolean).slice(0, -1)
      for (const part of path.split('/')) {
        if (part === '..') {
          if (!parts.length) return
          parts.pop()
        } else if (part && part !== '.') {
          parts.push(part)
        }
      }
      const relative = pages.find(page => page.pagePath === '/' + parts.join('/'))
      if (relative) return { pageName: relative.name, params }
    }
  }
  // Standalone RN can construct a navigator without a generated pageList.
  if (!pages.length) return handleUrl(url)
}

// 处理url转换成pageName与params
export function handleUrl (url: string): Record<string, any> {
  const path = url.split('?')[0]
  const pageName = camelCase(path.startsWith('/') ? path : `/${path}`)
  const params = queryString.parseUrl(url.startsWith('/') ? url.substr(1) : url).query || {}
  return {
    pageName,
    params
  }
}

export function updateCurrentJumpUrl (path: string) {
  globalAny.__taroJumpUrl = path
}

export function getCurrentJumpUrl (): string {
  return globalAny?.__taroJumpUrl ?? ''
}
