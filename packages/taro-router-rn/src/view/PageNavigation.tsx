import { useNavigationState, usePreventRemove } from '@react-navigation/native'
import * as React from 'react'
import { Pressable, Text } from 'react-native'

import type { PageReturn } from '../pageReturn'
import { isUserBack, reLaunch } from '../rootNavigation'
import { singleReturn } from '../openContainer'
import { OpenReturn } from './OpenScreen'

interface Props {
  control: PageReturn
  navigation: { dispatch(action: object): void, isFocused(): boolean, setOptions(options: object): void }
  routeKey: string
  home?: string
}

// The replayed action retains React Navigation's visited route keys. Rebuilding
// the action here would open the same dialog again on confirmation.
export function PageNavigation ({ control, navigation, routeKey, home }: Props) {
  const { enabled, hidden } = React.useSyncExternalStore(control.subscribe, control.snapshot)
  const atRoot = useNavigationState(state => state.routes[0]?.key === routeKey)
  const close = React.useContext(OpenReturn)
  usePreventRemove(enabled || !!close, ({ data: { action } }) => {
    if (!navigation.isFocused()) return navigation.dispatch(action)
    const leave = () => {
      if (!navigation.isFocused()) return
      if (close && singleReturn(action)) close(() => navigation.dispatch(action))
      else navigation.dispatch(action)
    }
    if (enabled && isUserBack(action)) control.ask(leave)
    else leave()
  })
  React.useLayoutEffect(() => {
    if (!home || !atRoot) return
    const onPress = () => control.ask(() => {
      if (navigation.isFocused()) void reLaunch({ url: home }).catch(error => console.error('return home failed', error))
    })
    navigation.setOptions({
      headerLeft: hidden ? () => null : ({ tintColor }) => (
        <Pressable accessibilityRole='button' accessibilityLabel='返回首页' hitSlop={8} onPress={onPress}
          style={{ minHeight: 40, minWidth: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
          <Text style={{ color: tintColor, fontSize: 16 }}>首页</Text>
        </Pressable>
      )
    })
  }, [atRoot, hidden, home, navigation, control])
  return null
}
