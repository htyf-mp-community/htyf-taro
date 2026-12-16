import React, { useEffect, useState } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import type { VoipRoomProps } from '@tarojs/components/types/VoipRoom'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'

type Props = Omit<VoipRoomProps, 'style'> & { style?: StyleProp<ViewStyle> }
type Host = React.ComponentType<Pick<Props, 'mode' | 'devicePosition' | 'openId' | 'objectFit'> & {
  onFailure(): void
}>

export default function VoipRoom (props: Props) {
  // Capture the owner once. Another window can become current before an RTC event arrives.
  const [Native] = useState(() => (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramVoipRoom?: Host } })
    .__DGZ_GLOBAL_CURRENT_MP_CLIENT__?.miniProgramVoipRoom)
  const { mode = 'camera', devicePosition = 'front', openId, objectFit = 'fill' } = props
  const valid = (mode === 'camera' || (mode === 'video' && !!openId)) &&
    (devicePosition === 'front' || devicePosition === 'back') && ['fill', 'cover', 'contain'].includes(objectFit)
  const fail = () => {
    if (props.onError) dispatchTouch(props.onError, {
      ...getWxAppEvent(undefined, props, 'error'),
      detail: { errCode: -1000, errMsg: 'voip-room:fail unable to create view' }
    })
  }
  useEffect(() => { if (!Native || !valid) fail() }, [Native, valid, mode, openId])
  return <View nativeID={props.id} style={[{ width: 300, height: 225, backgroundColor: 'black', overflow: 'hidden' }, props.style]}>
    {Native && valid && <Native mode={mode} devicePosition={devicePosition} openId={openId} objectFit={objectFit} onFailure={fail} />}
  </View>
}
