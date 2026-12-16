import {
  BaseNavigationContainer, createNavigatorFactory, StackRouter, useNavigationBuilder
} from '@react-navigation/core'
import * as React from 'react'
import { act, create } from 'react-test-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import { PageProvider } from '../src/provider'
import { OpenReturn } from '../src/view/OpenScreen'
import { createPageReturn, type PageReturn } from '../src/pageReturn'
import { navigateBack, navigateTo, navigationRef, reLaunch } from '../src/rootNavigation'

const alert = vi.hoisted(() => vi.fn())
// The parent Apps checkout may have a second pnpm installation of React.
vi.mock('react', async () => {
  const { createRequire } = await import('node:module')
  const local = createRequire(import.meta.url)
  const react = createRequire(local.resolve('react-test-renderer'))('react')
  return { ...react, default: react }
})
vi.mock('react-native', () => ({ Alert: { alert }, Pressable: 'Pressable', Text: 'Text' }))
vi.mock('@react-navigation/native', () => import('@react-navigation/core'))

// Exercise real navigation decisions, event propagation and visited-route
// tracking. Only the native views and the alert UI are replaced.
function Navigator (props) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter, props)
  return <NavigationContent>{state.routes.map(route => {
    const descriptor = descriptors[route.key]
    return <React.Fragment key={route.key}>
      {descriptor.options.headerLeft?.({ tintColor: 'black' })}
      {descriptor.render()}
    </React.Fragment>
  })}</NavigationContent>
}
const Stack = createNavigatorFactory(Navigator)()
const controls = new Map<string, PageReturn>()
let tree: ReturnType<typeof create>
function Screen (props) {
  const { route, navigation } = props
  const [control] = React.useState(createPageReturn)
  React.useEffect(() => {
    controls.set(route.key, control)
    const blur = navigation.addListener('blur', control.cancel)
    return () => { blur(); controls.delete(route.key); control.dispose() }
  }, [control, route.key, navigation])
  return <PageProvider {...props} currentPath={route.name} pageConfig={{}} pageReturn={control}>
    {null}
  </PageProvider>
}
function current () { return controls.get(navigationRef.current!.getCurrentRoute()!.key)! }
function depth () { return navigationRef.current!.getRootState().routes.length }
function back () { act(() => navigationRef.current!.goBack()) }
function respond (index: number, choice: number) { act(() => alert.mock.calls[index][2][choice].onPress()) }
function homeButtons () { return tree.root.findAllByProps({ accessibilityLabel: '返回首页' }) }
function mount (initial = 'home', close: React.ContextType<typeof OpenReturn> = null) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('__taroAppConfig', { appConfig: {}, pageList: ['home', 'edit'].map(name => ({ pagePath: '/' + name, name })) })
  act(() => {
    tree = create(<BaseNavigationContainer ref={navigationRef as any}>
      <Stack.Navigator initialRouteName={initial} screenLayout={({ children, route }) =>
        route.name === 'edit' ? <OpenReturn.Provider value={close}>{children}</OpenReturn.Provider> : children}>
        <Stack.Screen name='home' component={Screen} />
        <Stack.Screen name='edit' component={Screen} />
      </Stack.Navigator>
    </BaseNavigationContainer>)
  })
}
afterEach(() => {
  act(() => tree?.unmount())
  alert.mockClear()
  vi.unstubAllGlobals()
})

it('waits for confirmation before closing a card, replays the pop once and skips the effect on reset', async () => {
  const close = vi.fn()
  mount('home', close)
  await act(async () => { await navigateTo({ url: '/edit' }) })
  act(() => current().setMessage('有未保存的内容'))
  back()
  respond(0, 0)
  expect(close).not.toHaveBeenCalled()
  back()
  respond(1, 1)
  expect(close).toHaveBeenCalledOnce()
  expect(depth()).toBe(2)
  act(() => close.mock.calls[0][0]())
  expect(depth()).toBe(1)
  expect(alert).toHaveBeenCalledTimes(2)
  await act(async () => { await navigateTo({ url: '/edit' }) })
  await act(async () => { await reLaunch({ url: '/home' }) })
  expect(close).toHaveBeenCalledOnce()
  expect(depth()).toBe(1)
})

it('coalesces user back, honors cancel, and replays confirmation just once', async () => {
  mount()
  await act(async () => { await navigateTo({ url: '/edit' }) })
  act(() => current().setMessage('草稿尚未保存'))
  expect(homeButtons()).toHaveLength(0)
  back()
  back()
  expect(alert).toHaveBeenCalledOnce()
  expect(alert.mock.calls[0][1]).toBe('草稿尚未保存')
  respond(0, 0)
  expect(depth()).toBe(2)
  back()
  respond(1, 1)
  respond(1, 1)
  expect(alert).toHaveBeenCalledTimes(2)
  expect(depth()).toBe(1)
})

it('keeps separate guards for repeated routes and ignores stale confirmations', async () => {
  mount()
  await act(async () => { await navigateTo({ url: '/edit' }) })
  const first = current()
  act(() => first.setMessage('first'))
  back()
  await act(async () => { await navigateTo({ url: '/edit' }) })
  expect(current()).not.toBe(first)
  expect(current().snapshot().enabled).toBe(false)
  act(() => current().setMessage('second'))
  respond(0, 1)
  expect(depth()).toBe(3)
  await act(async () => { await navigateBack() })
  expect(depth()).toBe(2)
  expect(alert).toHaveBeenCalledOnce()
  back()
  expect(alert.mock.calls[1][1]).toBe('first')
  act(() => first.setMessage())
  respond(1, 1)
  expect(depth()).toBe(2)
  back()
  expect(depth()).toBe(1)
})

it('shows home on deep links, supports hiding it and keeps direct resets independent', async () => {
  mount('edit')
  expect(homeButtons()).toHaveLength(1)
  act(() => current().setMessage('确认回首页'))
  act(() => homeButtons()[0].props.onPress())
  expect(alert).toHaveBeenCalledOnce()
  respond(0, 1)
  expect(navigationRef.current!.getCurrentRoute()?.name).toBe('home')
  expect(homeButtons()).toHaveLength(0)
  await act(async () => { await reLaunch({ url: '/edit' }) })
  expect(homeButtons()).toHaveLength(1)
  act(() => { current().hideHome(); current().setMessage('勿弹出') })
  expect(homeButtons()).toHaveLength(0)
  await act(async () => { await reLaunch({ url: '/home' }) })
  expect(alert).toHaveBeenCalledOnce()
  expect(navigationRef.current!.getCurrentRoute()?.name).toBe('home')
})

it('ignores dismissed alerts and callbacks retained after a screen has unmounted', async () => {
  mount()
  await act(async () => { await navigateTo({ url: '/edit' }) })
  const draft = current()
  act(() => draft.setMessage('go back?'))
  back()
  act(() => alert.mock.calls[0][3].onDismiss())
  back()
  expect(alert).toHaveBeenCalledTimes(2)
  respond(0, 1)
  expect(depth()).toBe(2)
  await act(async () => { await reLaunch({ url: '/home' }) })
  await act(async () => { await navigateTo({ url: '/edit' }) })
  respond(1, 1)
  expect(depth()).toBe(2)
  expect(current()).not.toBe(draft)
  expect(current().snapshot().enabled).toBe(false)
})

it('preserves custom headers and uses the configured entry page for a deep link', async () => {
  mount('edit')
  vi.stubGlobal('__taroAppConfig', {
    appConfig: { entryPagePath: 'compose' },
    pageList: ['home', 'edit', 'compose'].map(name => ({ pagePath: '/' + name, name }))
  })
  function provider (pageConfig) {
    const navigation = { setOptions: vi.fn() }
    const view = new PageProvider({ pageConfig, navigation, children: null,
      currentPath: 'edit', route: { key: 'example' }, pageReturn: createPageReturn() })
    return (view.render() as any).props.children[0].props.home
  }
  expect(provider({})).toBe('/compose')
  expect(provider({ navigationStyle: 'custom' })).toBeUndefined()
  expect(provider({ htyf: { screenOptions: { headerLeft: () => null } } })).toBeUndefined()
})
