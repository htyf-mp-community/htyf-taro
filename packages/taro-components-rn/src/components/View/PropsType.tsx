import * as React from 'react'
import { StyleProp, ViewProps, ViewStyle } from 'react-native'

import type { AnimationProps } from '../hooks/useAnimation'

export interface _ViewProps extends ViewProps, AnimationProps {
  className?: string
  style?: StyleProp<ViewStyle>
  children?: React.ReactNode
}
