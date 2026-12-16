import * as React from 'react'
import type { View as NativeView } from 'react-native'
import { containerOptions, withOpenContainer, type OpenProps } from '@htyf-mp/taro-router-rn'
import { measure, QueryContext } from '../../query'
import { OpenTap } from '../hooks/OpenTap'
import { capturePicture } from '../Snapshot/picture'
import View from '../View'

type Props = React.ComponentProps<typeof View> & OpenProps

export default function OpenContainer (props: Props) {
  const { transitionType, transitionDuration, closedColor, closedElevation, closeBorderRadius, closedBorderRadius,
    middleColor, openColor, openElevation, openBorderRadius, style, ...view } = props
  const options = containerOptions({ transitionType, transitionDuration, closedColor, closedElevation, closeBorderRadius,
    closedBorderRadius, middleColor, openColor, openElevation, openBorderRadius })
  const node = React.useRef<NativeView>(null)
  const routeKey = React.useContext(QueryContext)?.routeKey
  const tap = (callback: () => void) => withOpenContainer({
    routeKey, options,
    measure: () => node.current ? measure(node.current) : Promise.resolve(null),
    picture: box => capturePicture(node, box)
  }, callback)
  const shadow = options.closedElevation
  return <OpenTap.Provider value={tap}>
    <View {...view} ref={node} collapsable={false} style={[{
      backgroundColor: options.closedColor, borderRadius: options.closedRadius,
      elevation: shadow, shadowOpacity: shadow ? 0.2 : 0, shadowRadius: shadow,
      shadowOffset: { width: 0, height: shadow / 2 }
    }, style]} />
  </OpenTap.Provider>
}
