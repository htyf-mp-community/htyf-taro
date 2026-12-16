import { useRuntimeFont } from '../../resources'
import { QueryContext, useQueryNode } from '../../query'
/**
 * ✔ selectable
 * ✘ space
 * ✘ decode: Fixed value TRUE
 */

import * as React from 'react'
import {
  Text
} from 'react-native'

import { TextProps } from './PropsType'
import { useAnimation } from '../hooks/useAnimation'
import { OpenTap } from '../hooks/OpenTap'

const _Text: React.FC<TextProps> = (props) => {
  const { style, children, selectable, onClick, ...otherProps } = useAnimation(props)
  const textStyle = useRuntimeFont(style, React.useContext(QueryContext)?.fonts)
  const run = React.useContext(OpenTap)
  const queryRef = useQueryNode<Text>({ ...otherProps, style })
  return (
    <Text ref={queryRef}
      selectable={!!selectable}
      style={textStyle}
      onPress={onClick && (event => run(() => onClick(event)))}
      {...otherProps}
    >
      {children}
    </Text>
  )
}

_Text.displayName = '_Text'

export default _Text
