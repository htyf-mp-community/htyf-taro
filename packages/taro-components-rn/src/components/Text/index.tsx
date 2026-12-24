import { useRuntimeFont } from '../../resources'
import { QueryContext, useQueryNode } from '../../query'

import * as React from 'react'
import {
  Text
} from 'react-native'

import { TextProps } from './PropsType'
import { useAnimation } from '../hooks/useAnimation'
import { OpenTap } from '../hooks/OpenTap'

const spaces = { ensp: '\u2002', emsp: '\u2003', nbsp: '\u00a0' }
const entities: Record<string, string> = { ...spaces, lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

function formatText (child: React.ReactNode, space: TextProps['space'], decode?: boolean) {
  if (typeof child !== 'string') return child
  const text = space && spaces[space] ? child.replace(/ /g, spaces[space]) : child
  return decode ? text.replace(/&(ensp|emsp|nbsp|lt|gt|amp|quot|apos);/g, (_, name) => entities[name]) : text
}

const _Text: React.FC<TextProps> = (props) => {
  const { style, children, selectable, onClick, space, decode, ...otherProps } = useAnimation(props)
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
      {space || decode ? React.Children.map(children, child => formatText(child, space, decode)) : children}
    </Text>
  )
}

_Text.displayName = '_Text'

export default _Text
