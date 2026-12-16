import * as React from 'react'
import { StyleProp, ViewStyle } from 'react-native'

import type { AnimationProps } from '../hooks/useAnimation'

export interface TextProps extends AnimationProps {
  id?: string
  style?: StyleProp<ViewStyle>
  children?: React.ReactNode
  selectable?: boolean
  onClick?: (event: import('react-native').GestureResponderEvent) => void
}
