import React from 'react'

import { appErrors } from './appErrors'
import { Current } from './current'
import { AppInstance, PageLifeCycle } from './instance'
import { getPageInstance, injectPageInstance, PageContext } from './page'
import { HOOKS_APP_ID, isArray, isFunction } from './utils'

const taroHooks = (lifecycle: keyof PageLifeCycle | keyof AppInstance) => {
  return (fn: Function) => {
    const id = React.useContext(PageContext) || HOOKS_APP_ID

    const fnRef = React.useRef(fn)
    if (fnRef.current !== fn) fnRef.current = fn

    React.useLayoutEffect(() => {
      let inst = getPageInstance(id)
      let first = false
      if (inst == null) {
        first = true
        inst = Object.create(null)
      }

      inst = inst!

      const callback = (...args: any) => fnRef.current(...args)
      // @ts-ignore
      if (isFunction(inst[lifecycle])) {
        // @ts-ignore
        (inst[lifecycle] as any) = [inst[lifecycle], callback]
      } else {
        // @ts-ignore
        (inst[lifecycle] as any) = [
          // @ts-ignore
          ...((inst[lifecycle] as any) || []),
          callback
        ]
      }

      if (first) {
        injectPageInstance(inst!, id)
      }
      return () => {
        const inst = getPageInstance(id)
        if (!inst) return
        // @ts-ignore
        const list = inst[lifecycle]
        if (list === callback) {
        // @ts-ignore
          (inst[lifecycle] as any) = undefined
        } else if (isArray(list)) {
        // @ts-ignore
          (inst[lifecycle] as any) = list.filter(item => item !== callback)
        }
      }
    }, [id])
  }
}

export const useDidShow = taroHooks('componentDidShow')

export const useDidHide = taroHooks('componentDidHide')

export const useLoad = taroHooks('onLoad')

export const useReady = taroHooks('onReady')

export const useUnload = taroHooks('onUnload')

export const usePullDownRefresh = taroHooks('onPullDownRefresh')

export const useReachBottom = taroHooks('onReachBottom')

export const usePageScroll = taroHooks('onPageScroll')

export const useResize = taroHooks('onResize')

export const useShareAppMessage = taroHooks('onShareAppMessage')

export const useSaveExitState = taroHooks('onSaveExitState')

export const useAddToFavorites = taroHooks('onAddToFavorites')

export const useShareTimeline = taroHooks('onShareTimeline')

export const useTabItemTap = taroHooks('onTabItemTap')

export const useLaunch = taroHooks('onLaunch')

export const usePageNotFound = taroHooks('onPageNotFound')

function useAppListener<T> (subscribe: (listener: (value: T) => unknown) => () => void, fn: (value: T) => unknown) {
  const current = React.useRef(fn)
  current.current = fn
  React.useLayoutEffect(() => subscribe(event => current.current(event)), [subscribe])
}

export const useError = (fn: (message: string) => void) => useAppListener(appErrors().subscribeError, fn)
export const useUnhandledRejection = (fn: (event: { reason: unknown, promise: Promise<unknown> }) => void) =>
  useAppListener(appErrors().subscribeRejection, fn)

export const useRouter = (dynamic = false) => {
  return dynamic ? Current.router : React.useMemo(() => Current.router, [])
}

export const useScope = () => undefined
