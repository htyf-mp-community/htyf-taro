/**
 * ✔ size
 * ✔ type
 * ✔ plain
 * ✔ disabled
 * ✔ loading
 * ✔ formType (form-type)
 * ✔ hoverStyle: Convert hoverClass to hoverStyle.
 * ✘ hoverStopPropagation
 * ✔ hoverStartTime
 * ✔ hoverStayTime
 * ✔ onClick
 * - open-type
 * ✔ lang
 * ✔ bindgetuserinfo
 * - session-from
 * - send-message-title
 * - send-message-path
 * - send-message-img
 * - show-message-card
 * - bindcontact
 * - bindgetphonenumber
 * ✔ bindchooseavatar
 * - app-parameter
 * - binderror
 * - bindopensetting
 *
 * Loading icon (svg): data:image/svg+xml;charset=utf8, <svg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 100 100'><path fill='none' d='M0 0h100v100H0z'/><rect width='7' height='20' x='46.5' y='40' fill='%23E9E9E9' rx='5' ry='5' transform='translate(0 -30)'/><rect width='7' height='20' x='46.5' y='40' fill='%23989697' rx='5' ry='5' transform='rotate(30 105.98 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%239B999A' rx='5' ry='5' transform='rotate(60 75.98 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23A3A1A2' rx='5' ry='5' transform='rotate(90 65 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23ABA9AA' rx='5' ry='5' transform='rotate(120 58.66 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23B2B2B2' rx='5' ry='5' transform='rotate(150 54.02 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23BAB8B9' rx='5' ry='5' transform='rotate(180 50 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23C2C0C1' rx='5' ry='5' transform='rotate(-150 45.98 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23CBCBCB' rx='5' ry='5' transform='rotate(-120 41.34 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23D2D2D2' rx='5' ry='5' transform='rotate(-90 35 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23DADADA' rx='5' ry='5' transform='rotate(-60 24.02 65)'/><rect width='7' height='20' x='46.5' y='40' fill='%23E2E2E2' rx='5' ry='5' transform='rotate(-30 -5.98 65)'/></svg>
 * Loading icon for warn type (svg): data:image/svg+xml;charset=utf8, %3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 100 100'%3E%3Cpath fill='none' d='M0 0h100v100H0z'/%3E%3Crect xmlns='http://www.w3.org/2000/svg' width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.56)' rx='5' ry='5' transform='translate(0 -30)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.5)' rx='5' ry='5' transform='rotate(30 105.98 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.43)' rx='5' ry='5' transform='rotate(60 75.98 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.38)' rx='5' ry='5' transform='rotate(90 65 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.32)' rx='5' ry='5' transform='rotate(120 58.66 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.28)' rx='5' ry='5' transform='rotate(150 54.02 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.25)' rx='5' ry='5' transform='rotate(180 50 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.2)' rx='5' ry='5' transform='rotate(-150 45.98 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.17)' rx='5' ry='5' transform='rotate(-120 41.34 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.14)' rx='5' ry='5' transform='rotate(-90 35 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.1)' rx='5' ry='5' transform='rotate(-60 24.02 65)'/%3E%3Crect width='7' height='20' x='46.5' y='40' fill='rgba(255,255,255,.03)' rx='5' ry='5' transform='rotate(-30 -5.98 65)'/%3E%3C/svg%3E
 */

import * as React from 'react'
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Image,
  StyleProp,
  Text,
  TouchableWithoutFeedback,
  View,
  ViewStyle
} from 'react-native'

import ladingPng from '../../assets/loading.png'
import loadingWarnPng from '../../assets/loading-warn.png'
import { extracteTextStyle, noop } from '../../utils'
import { QueryContext } from '../../query'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'
import { OpenTap } from '../hooks/OpenTap'
import { ButtonProps, ButtonState } from './PropsType'
import { type AnimationProps, useAnimation } from '../hooks/useAnimation'
import styles from './styles'

const Loading = (props: { type: ButtonProps['type'], hasSibling: boolean }) => {
  const { type = 'primary', hasSibling } = props
  const rotate = React.useRef(new Animated.Value(0)).current

  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotate, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    )
    animation.start()

    return () => {
      animation.stop()
    }
  }, [])

  const rotateDeg: Animated.AnimatedInterpolation<string | number> = rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  })

  const loadingStyle = {
    ...styles.loading,
    transform: [{ rotate: rotateDeg }]
  }
  if (!hasSibling) {
    loadingStyle.marginRight = 0
  }

  return (
    <Animated.View testID='loading' style={loadingStyle}>
      <Image
        accessibilityLabel='loading image'
        source={
          type === 'warn' ? loadingWarnPng : ladingPng
        }
        style={styles.loadingImg}
      />
    </Animated.View>
  )
}

const ButtonView = React.forwardRef<View, React.ComponentProps<typeof View> & AnimationProps>((props, ref) =>
  <View {...useAnimation(props)} ref={ref} />)

class _Button extends React.Component<ButtonProps, ButtonState> {
  static displayName = '_Button'
  static defaultProps = {
    size: 'default',
    type: 'default',
    hoverStyle: { opacity: 0.8 },
    hoverStartTime: 20,
    hoverStayTime: 70,
    disabled: false,
  }

  $touchable = React.createRef<TouchableWithoutFeedback>()

  isTouchEnd = false
  pressInTimer: ReturnType<typeof setTimeout>
  pressOutTimer: ReturnType<typeof setTimeout>

  state: ButtonState = {
    isHover: false
  }

  private readonly client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: {
    miniProgramUser?: {
      getUserInfo (lang?: ButtonProps['lang']): Promise<object>
      chooseAvatar (): Promise<object>
    }
    shareMiniProgramButton?: (target: object) => Promise<void>
    miniProgramPrivacyButton?: (id: string, dispatch: () => void) => Promise<void>
  } }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  private removed = false
  static contextType = QueryContext
  private get queryScope () { return this.context as React.ContextType<typeof QueryContext> }
  private unregister?: () => void
  private setNode = (node: View | null) => {
    const current = this
    this.unregister?.()
    if (node) this.unregister = this.queryScope?.register({ node, get props () { return current.props } })
  }

  componentWillUnmount():void {
    this.removed = true
    clearTimeout(this.pressOutTimer)
    clearTimeout(this.pressInTimer)
  }

  private userAction = (kind: 'chooseAvatar' | 'getUserInfo', event?: GestureResponderEvent) => {
    const { lang, onGetUserInfo, onChooseAvatar } = this.props
    const callback = kind === 'chooseAvatar' ? onChooseAvatar : onGetUserInfo
    const base = getWxAppEvent(event, this.props, kind.toLowerCase())
    const deliver = (detail: object) => {
      if (callback && !this.removed) dispatchTouch(callback, { ...base, detail })
    }
    const user = this.client?.miniProgramUser
    if (!user) return deliver({ errMsg: kind + ':fail not supported' })
    const request = kind === 'chooseAvatar' ? user.chooseAvatar() : user.getUserInfo(lang)
    void request.then(deliver, error => {
      const denied = /auth deny|permission|privacy/.test(error?.errMsg ?? error?.message)
      deliver({ errMsg: kind + (denied ? ':fail auth deny' : ':fail cancel') })
    })
  }

  onPress = (event?: GestureResponderEvent): void => {
    const { disabled, onClick = noop } = this.props
    if (disabled || this.removed) return
    const { id, openType, onAgreePrivacyAuthorization } = this.props
    if (openType === 'chooseAvatar' || openType === 'getUserInfo') this.userAction(openType, event)
    if (openType === 'agreePrivacyAuthorization' || openType === 'getUserInfo|agreePrivacyAuthorization') {
      const detail = getWxAppEvent(event, this.props, 'agreeprivacyauthorization')
      void this.client?.miniProgramPrivacyButton?.(id ?? '', () => {
        if (this.removed) return
        if (onAgreePrivacyAuthorization) dispatchTouch(onAgreePrivacyAuthorization, detail)
        if (openType === 'getUserInfo|agreePrivacyAuthorization') this.userAction('getUserInfo', event)
      })
    }
    const tap = getWxAppEvent(event, this.props)
    if (openType === 'share') {
      void this.client?.shareMiniProgramButton?.(tap.currentTarget).catch(error => console.error('share failed', error))
    }
    dispatchTouch(onClick, tap)
  }

  onPressIn = (): void => {
    const { hoverStartTime, hoverStyle } = this.props
    this.isTouchEnd = false
    if (hoverStyle) {
      this.pressInTimer = setTimeout(() => {
        this.setState({ isHover: true }, () => {
          if (this.isTouchEnd) {
            // short press
            this.stopHover()
          }
        })
        clearTimeout(this.pressInTimer)
      }, hoverStartTime)
    }
  }

  stopHover = (): void => {
    const { hoverStayTime } = this.props
    this.pressOutTimer = setTimeout(() => {
      this.setState({ isHover: false })
      clearTimeout(this.pressOutTimer)
    }, hoverStayTime)
  }

  onPressOut = (): void => {
    const { hoverStyle } = this.props
    const { isHover } = this.state
    this.isTouchEnd = true
    if (hoverStyle && isHover) {
      // long press or error boundary
      this.stopHover()
    }
  }

  _simulateNativePress = (evt: GestureResponderEvent): void => {
    const node = this.$touchable.current
    node && node.props.onPress && node.props.onPress(evt)
  }

  render(): React.ReactNode {
    const {
      style,
      children,
      size = 'default',
      type = 'default',
      plain,
      disabled,
      loading,
      hoverStyle,
    } = this.props

    const isDefaultSize: boolean = size === 'default'
    const isDefaultType: boolean = type === 'default'
    const themeColorMap: { default: string[], primary: string[], warn: string[] } = {
      default: ['#F8F8F8', '#f7f7f7'],
      primary: ['#1AAD19', '#9ED99D'],
      warn: ['#E64340', '#EC8B89']
    }
    // Use themeColorMap normally as PLAIN is false (by default),
    // otherwise use rgb(53,53,53) for plain-default-type particularly.
    const themeColor: string =
      plain && isDefaultType ? `rgba(53,53,53,${disabled ? 0.6 : 1})` : themeColorMap[type][disabled ? 1 : 0]
    const backgroundColor: string = plain ? 'transparent' : themeColor
    const borderStyle: StyleProp<ViewStyle> = plain && { borderWidth: 1, borderColor: themeColor }
    const textColor: string = plain
      ? themeColor
      : isDefaultType
        ? `rgba(0,0,0,${disabled ? 0.3 : 1})`
        : `rgba(255,255,255,${disabled ? 0.6 : 1})`
    const textHoverStyle = this.state.isHover ? extracteTextStyle(hoverStyle) : {}

    return (
      <OpenTap.Consumer>{run => <TouchableWithoutFeedback
        onPress={event => run(() => this.onPress(event))}
        onLongPress={this.props.onLongPress && (event => {
          if (!this.props.disabled && this.props.onLongPress) {
            dispatchTouch(this.props.onLongPress, getWxAppEvent(event, this.props, 'longpress'))
          }
        })}
        onPressIn={this.onPressIn}
        onPressOut={this.onPressOut}
        ref={this.$touchable}
        accessibilityRole="button"
        disabled={disabled}
      >
        <ButtonView
          id={this.props.id}
          animation={this.props.animation}
          onTransitionEnd={this.props.onTransitionEnd}
          ref={this.setNode}
          style={[
            styles.btn,
            !isDefaultSize && styles.btnMini,
            { backgroundColor },
            borderStyle,
            style,
            this.state.isHover && hoverStyle
          ]}
        >
          {loading && <Loading hasSibling={!!React.Children.count(children)} type={type} />}
          {
            Array.isArray(children) ? (
              children.map((c: never, i: number) => (
                <Text key={i} style={[styles.btnText, !isDefaultSize && styles.btnTextMini, { color: textColor }, textHoverStyle]}>
                  {c}
                </Text>
              ))
            ) : (['string', 'number'].indexOf(typeof children) > -1) ? (
              <Text style={[styles.btnText, !isDefaultSize && styles.btnTextMini, { color: textColor }, textHoverStyle]}>{children}</Text>
            ) : (
              children
            )}
        </ButtonView>
      </TouchableWithoutFeedback>}</OpenTap.Consumer>
    )
  }
}

export default _Button
