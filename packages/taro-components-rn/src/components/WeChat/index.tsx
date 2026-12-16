import React, { useEffect, useRef, useState } from 'react'
import { Pressable } from 'react-native'
import type { ChannelLiveProps } from '@tarojs/components/types/ChannelLive'
import type { ChannelVideoProps } from '@tarojs/components/types/ChannelVideo'
import type { OfficialAccountProps } from '@tarojs/components/types/OfficialAccount'
import type { FunctionalPageNavigatorProps } from '@tarojs/components/types/FunctionalPageNavigator'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'

type Props = {
  ChannelLive: ChannelLiveProps
  ChannelVideo: ChannelVideoProps
  OfficialAccount: OfficialAccountProps
  FunctionalPageNavigator: FunctionalPageNavigatorProps & { children?: React.ReactNode }
}
type Client = { miniProgramWeChatComponents?: { [K in keyof Props]?: React.ComponentType<Props[K]> } }

function optionalView<K extends keyof Props> (name: K, tag: string) {
  function WeChatView (props: Props[K]) {
    // Bind once to the window that created the element.
    const [View] = useState(() => {
      const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Client }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
      return client?.miniProgramWeChatComponents?.[name] as React.ComponentType<Props[K]> | undefined
    })
    const reported = useRef(false)
    function fail (callback: Function, type: string) {
      dispatchTouch(callback, {
        ...getWxAppEvent(undefined, props, type),
        detail: { errMsg: tag + ':fail not supported', ...(name === 'OfficialAccount' && { status: 4 }) }
      })
    }
    useEffect(() => {
      if (!View && !reported.current && 'onError' in props && props.onError) {
        reported.current = true
        fail(props.onError, 'error')
      }
    }, [View, props])
    if (View) return React.createElement(View, props)
    if (name !== 'FunctionalPageNavigator') return null
    const { children, onFail } = props as Props['FunctionalPageNavigator']
    return <Pressable nativeID={props.id} onPress={() => onFail && fail(onFail, 'fail')}>{children}</Pressable>
  }
  WeChatView.displayName = name
  return WeChatView
}

export const ChannelLive = optionalView('ChannelLive', 'channel-live')
export const ChannelVideo = optionalView('ChannelVideo', 'channel-video')
export const OfficialAccount = optionalView('OfficialAccount', 'official-account')
export const FunctionalPageNavigator = optionalView('FunctionalPageNavigator', 'functional-page-navigator')
