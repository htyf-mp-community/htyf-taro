import type { StyleProp, ViewStyle } from 'react-native'
import type { ClickableEventRet } from '../hooks/PropsType'

export type EventName = 'onBeforeEnter' | 'onEnter' | 'onAfterEnter' | 'onBeforeLeave' | 'onLeave' | 'onAfterLeave' |
  'onClickOverlay' | 'onEnterCancelled' | 'onLeaveCancelled' | 'onRequestClose'

export type PageContainerProps = Partial<Record<EventName, (event: ClickableEventRet) => void>> & {
  id?: string
  className?: string
  style?: StyleProp<ViewStyle>
  show?: boolean
  duration?: number
  zIndex?: number
  overlay?: boolean
  position?: 'top' | 'bottom' | 'right' | 'center'
  round?: boolean
  closeOnSlideDown?: boolean
  overlayStyle?: string | StyleProp<ViewStyle>
  customStyle?: string | StyleProp<ViewStyle>
  children?: React.ReactNode
}
