import { useEffect, useRef, useState } from 'react'
import { Image, Text, type ImageStyle, type StyleProp, type TextStyle } from 'react-native'
import type { OpenDataProps } from '@tarojs/components/types/OpenData'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'

type Props = Omit<OpenDataProps, 'style'> & { style?: StyleProp<TextStyle> }
type Host = {
  openData (type: string, lang?: string, openGid?: string): Promise<string>
  onAccountChange? (fn: () => void): (() => void) | undefined
}

export default function OpenData (props: Props) {
  const [host] = useState(() => (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramUser?: Host } })
    .__DGZ_GLOBAL_CURRENT_MP_CLIENT__?.miniProgramUser)
  const { type, lang = 'en', openGid, defaultText = '', defaultAvatar, id, style } = props
  const current = useRef(props)
  current.current = props
  const [data, setData] = useState<{ type: string, lang: string, openGid?: string, value: string }>()
  useEffect(() => {
    let cancelled = false
    const finish = (value: string) => {
      if (cancelled) return
      setData({ type, lang, openGid, value })
      const { onError } = current.current
      if (!value && onError) dispatchTouch(onError, {
        ...getWxAppEvent(undefined, current.current, 'error'),
        detail: { errMsg: 'open-data:fail data unavailable' }
      })
    }
    const off = type === 'groupName' ? host?.onAccountChange?.(() => {
      finish('')
      cancelled = true
    }) : undefined
    if (host) void host.openData(type, lang, openGid).then(finish, () => finish(''))
    else finish('')
    return () => {
      cancelled = true
      off?.()
    }
  }, [host, type, lang, openGid])

  const value = data?.type === type && data.lang === lang && data.openGid === openGid ? data.value : ''
  if (type === 'userAvatarUrl') {
    const src = value || defaultAvatar
    const source = typeof src === 'string' ? { uri: src } : src
    return <Image nativeID={id} source={source} style={[{ width: 64, height: 64 }, style as StyleProp<ImageStyle>]} />
  }
  return <Text nativeID={id} style={style}>{value || defaultText}</Text>
}
