import type { ComponentPropsWithoutRef } from 'react'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'
import View from '../View'

import type { NavigatorProps } from '@tarojs/components/types/Navigator'
import type Taro from '@tarojs/taro'

type Host = { taro?: Partial<Pick<typeof Taro, 'navigateToMiniProgram' | 'navigateBackMiniProgram' | 'exitMiniProgram'>> }
let router: typeof import('@htyf-mp/taro-router-rn') | undefined
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  router = require('@htyf-mp/taro-router-rn')
} catch {}

export default function Navigator (props: NavigatorProps) {
  const {
    url = '', openType = 'navigate', target = 'self', delta,
    appId, path, shortLink, extraData, version, onClick, onSuccess, onFail, onComplete, ...view
  } = props
  const navigate = () => {
    if (target === 'miniProgram') {
      const api = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Host }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__?.taro
      if (openType === 'navigate' && api?.navigateToMiniProgram) {
        return api.navigateToMiniProgram({ appId, path, extraData, envVersion: version, shortLink })
      }
      if (openType === 'navigateBack' && api?.navigateBackMiniProgram) return api.navigateBackMiniProgram({ extraData })
      if (openType === 'exit' && api?.exitMiniProgram) return api.exitMiniProgram()
      throw Error('miniProgram ' + openType + ' not supported')
    }
    if (!router) throw Error('router unavailable')
    switch (openType) {
      case 'navigateBack': return router.navigateBack({ delta })
      case 'redirect': return router.redirectTo({ url })
      case 'switchTab': return router.switchTab({ url })
      case 'reLaunch': return router.reLaunch({ url })
      case 'navigate': return router.navigateTo({ url })
      default: throw Error('invalid openType')
    }
  }
  const handleClick = async (event: unknown) => {
    if (onClick) dispatchTouch(onClick, event)
    let success = true
    let detail: unknown
    try {
      detail = await navigate()
    } catch (error) {
      success = false
      detail = error && typeof error === 'object' && 'errMsg' in error
        ? error : { errMsg: 'navigator:fail ' + (error instanceof Error ? error.message : String(error)) }
    }
    const emit = (fn: typeof onSuccess, type: string) => {
      if (fn) dispatchTouch(fn, { ...getWxAppEvent(undefined, props, type), detail })
    }
    try { emit(success ? onSuccess : onFail, success ? 'success' : 'fail') }
    finally { emit(onComplete, 'complete') }
  }
  return <View {...view as ComponentPropsWithoutRef<typeof View>} onClick={handleClick} />
}
