import type { getWxAppEvent } from '../hooks/useClickable'
import type { AnimationProps } from '../hooks/useAnimation'
import { StyleProp, ViewStyle } from 'react-native'

type ButtonEvent<Detail> = Omit<ReturnType<typeof getWxAppEvent>, 'detail'> & { detail: Detail }
export interface ButtonState {
  isHover: boolean
}

export interface ButtonProps extends AnimationProps {
  style?: StyleProp<ViewStyle>
  children?: React.ReactNode
  id?: string
  size?: 'default' | 'mini'
  type?: 'primary' | 'default' | 'warn'
  plain?: boolean
  disabled?: boolean
  loading?: boolean
  formType?: 'submit' | 'reset'
  hoverStyle?: StyleProp<ViewStyle>
  // hoverStopPropagation: boolean;
  hoverStartTime?: number
  hoverStayTime?: number
  openType?: string
  lang?: 'en' | 'zh_CN' | 'zh_TW'
  onChooseAvatar?: (event: ButtonEvent<{ avatarUrl?: string, errMsg: string }>) => void
  onGetUserInfo?: (event: ButtonEvent<{ userInfo?: { nickName: string, avatarUrl: string }, rawData?: string, errMsg: string }>) => void
  onAgreePrivacyAuthorization?: (event: ReturnType<typeof getWxAppEvent>) => void
  onClick?: (event: ReturnType<typeof getWxAppEvent>) => void
  onLongPress?: (event: ReturnType<typeof getWxAppEvent>) => void
}
