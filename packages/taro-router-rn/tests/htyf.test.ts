import { getPathFromState } from '@react-navigation/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRouter, getInitOptions } from '../src/router'
import { hideTabBar, showTabBar, watchTabBarVisibility } from '../src/tabBar'
import { navigate, navigateBack, navigateTo, navigationRef, reLaunch, switchTab } from '../src/rootNavigation'
import { containerFrame, containerOptions, containerPush, containerRouter, localBox, openSource, singleReturn, withOpenContainer } from '../src/openContainer'

vi.mock('react-native', () => ({}))
vi.mock('@react-navigation/native', () => ({
  NavigationContainer: 'NavigationContainer',
  CommonActions: {
    reset: (state) => ({ type: 'RESET', payload: state }),
    navigate: (name, params) => ({ type: 'NAVIGATE', payload: { name, params } })
  },
  StackActions: {
    push: (name, params) => ({ type: 'PUSH', name, params }),
    pop: count => ({ type: 'POP', count }),
    popToTop: () => ({ type: 'POP_TO_TOP' })
  }
}))
vi.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => ({ Navigator: 'Stack', Screen: 'Screen' }), CardStyleInterpolators: { forNoAnimation: 'none' }
}))
vi.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({ Navigator: 'NativeStack', Screen: 'NativeScreen' })
}))
vi.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => ({ Navigator: 'Tabs', Screen: 'Tab' })
}))
vi.mock('../src/view/BackButton', () => ({ default: null }))
vi.mock('../src/view/HeadTitle', () => ({ default: null }))
vi.mock('../src/view/TabBar', () => ({ default: 'TabBar' }))

afterEach(() => {
  vi.unstubAllGlobals()
  navigationRef.current = null
})

const pages = ['home', 'other', 'detail'].map(key => ({
  pagePath: '/pages/' + key + '/index', name: 'pages' + key[0].toUpperCase() + key.slice(1) + 'Index', component: () => null
}))
const tabBar = { list: pages.slice(0, 2).map(({ pagePath }) => ({ pagePath, text: pagePath })) }
const config = { pages, tabBar }
const stack = (options) => createRouter({ ...config, ...options }, {}).props.children.props
function mount () {
  vi.stubGlobal('__taroAppConfig', { appConfig: { tabBar }, pageList: pages })
  const dispatch = vi.fn()
  navigationRef.current = {
    dispatch, isReady: () => true, getCurrentRoute: () => ({ name: pages[0].name }),
    getRootState: () => ({ index: 1, routes: [{ name: 'tabNav' }, { name: pages[2].name }] })
  } as any
  return dispatch
}
describe('OpenContainer navigation', () => {
  const card = { options: containerOptions({}), measure: async () => null, picture: async () => undefined }
  const url = '../detail/index?source=card'
  it.each([true, false])('attaches only to the pushed route with native stack %s, with or without tabs', async useNativeStack => {
    const dispatch = mount()
    await withOpenContainer(card, () => navigateTo({ url }))
    const action = dispatch.mock.calls[0][0]
    expect(openSource(action)).toBe(card)
    const root = { key: 'first' }, detail = { key: 'second', params: action.params }
    const next = { index: 1, routes: [root, detail] }
    for (const tabs of [tabBar, undefined]) {
      const nav = stack({ htyfConfig: { useNativeStack }, tabBar: tabs })
      const router = nav.UNSTABLE_router({ getStateForAction: () => next })
      const result = router.getStateForAction({ routes: [root] }, action, {})
      const route = result.routes[1]
      expect(openSource(route)).toBe(card)
      expect(openSource(detail)).toBeUndefined()
      expect(result.routes[0]).toBe(root)
      expect(Reflect.ownKeys(route.params)).toEqual(['source'])
      expect(JSON.stringify(result)).toBe(JSON.stringify(next))
      const screen = tabs ? nav.children[1][0] : nav.children[2]
      expect(screen.props.options({ route })).toMatchObject({ presentation: 'transparentModal', animation: 'none' })
      expect(screen.props.options({ route: detail })).toEqual({})
      expect(nav.screenLayout({ route, children: 'page' }).props.source).toBe(card)
      expect(nav.screenLayout({ route: root, children: 'page' })).toBe('page')
      expect(router.getStateForAction(next, action, {})).toBe(next)
    }
  })

  it('keeps a failed or delayed click out of subsequent navigation', async () => {
    const dispatch = mount()
    await expect(withOpenContainer(card, () => navigateTo({ url: '/missing' }))).rejects.toThrow('page not found')
    expect(() => withOpenContainer(card, () => { throw new Error('cancelled') })).toThrow('cancelled')
    await withOpenContainer(card, async () => { await Promise.resolve(); await navigateTo({ url }) })
    await withOpenContainer({ ...card, options: containerOptions({ transitionDuration: 0 }) }, () => navigateTo({ url }))
    expect(dispatch).toHaveBeenCalledTimes(2)
    for (const [action] of dispatch.mock.calls) expect(openSource(action)).toBeUndefined()
    expect(containerRouter({ getStateForAction: () => null }).getStateForAction({}, {}, {})).toBeNull()
  })

  it('rejects a stale source and repeated pushes within the same click with one fail/complete each', async () => {
    const dispatch = mount(), fail = vi.fn(), complete = vi.fn(), success = vi.fn()
    const request = () => navigateTo({ url, fail, success, complete })
    await expect(withOpenContainer({ ...card, routeKey: 'old' }, request)).rejects.toThrow('no longer active')
    const [first, second] = withOpenContainer(card, () => [request(), request()])
    await expect(second).rejects.toThrow('no longer active')
    await expect(first).resolves.toMatchObject({ errMsg: 'navigateTo:ok' })
    expect(dispatch).toHaveBeenCalledOnce()
    expect(success).toHaveBeenCalledOnce()
    expect(fail).toHaveBeenCalledTimes(2)
    expect(complete).toHaveBeenCalledTimes(3)
  })

  it('restores nested click contexts and only intercepts a single-step return', () => {
    const child = { ...card }
    withOpenContainer(card, () => {
      withOpenContainer(child, () => expect(openSource(containerPush({}))).toBe(child))
      expect(openSource(containerPush({}))).toBe(card)
    })
    expect(singleReturn({ type: 'GO_BACK' })).toBe(true)
    expect(singleReturn({ type: 'POP', payload: { count: 1 } })).toBe(true)
    expect(singleReturn({ type: 'POP', payload: { count: 2 } })).toBe(false)
    for (const type of ['POP_TO_TOP', 'RESET', 'REPLACE']) expect(singleReturn({ type })).toBe(false)
  })

  it('maps window coordinates into the page and interpolates both transition styles', () => {
    const stage = { left: 8, top: 74, width: 400, height: 800 }
    const box = { left: 28, top: 184, width: 200, height: 100 }
    const local = localBox(box, stage)!
    expect(local).toMatchObject({ left: 20, top: 110 })
    for (const invalid of [{ width: 0 }, { height: NaN }, { top: 900 }, { left: -206 }]) {
      expect(localBox({ ...box, ...invalid }, stage)).toBeUndefined()
    }
    expect(containerOptions({ transitionDuration: Infinity, closedBorderRadius: 18 }))
      .toMatchObject({ duration: 300, closedRadius: 18, openRadius: 0 })
    const fade = containerOptions({ closeBorderRadius: 20, closedElevation: 6, openElevation: 2 })
    expect(containerFrame(local, stage, fade, -1)).toMatchObject({ ...local, closed: 1, open: 0, radius: 20 })
    expect(containerFrame(local, stage, fade, 0.5)).toMatchObject({
      left: 10, top: 55, width: 300, height: 450, closed: 0.5, open: 0.5, radius: 10, elevation: 4
    })
    expect(containerFrame(local, stage, fade, 2)).toMatchObject({ left: 0, width: 400, height: 800, closed: 0, open: 1 })
    const through = containerOptions({ transitionType: 'fadeThrough' })
    expect(containerFrame(local, stage, through, 0.35)).toMatchObject({ closed: 0, middle: 1, open: 0 })
  })
})

describe('HTYF navigation', () => {
  it('records successful dispatches with the canonical target path and no query parameters', async () => {
    mount()
    const record = vi.fn()
    await navigate({ url: '../detail/index?key=private' }, 'navigateTo', record)
    expect(record).toHaveBeenCalledWith('navigateTo', 'pages/detail/index', expect.any(Number))
    await expect(navigate({ url: '/missing' }, 'navigateTo', record)).rejects.toThrow('page not found')
    expect(record).toHaveBeenCalledOnce()
    navigationRef.current!.getRootState = () => ({
      index: 1, routes: [{ name: 'tabNav', state: { index: 0, routes: [{ name: pages[0].name }] } }, { name: pages[2].name }]
    } as any)
    await navigate({}, 'navigateBack', record)
    expect(record).toHaveBeenLastCalledWith('navigateBack', pages[0].pagePath.slice(1), expect.any(Number))
  })
  it('recomputes launches and opens a non-tab deep link even with tabs', () => {
    expect(getInitOptions(config).path).toBe(pages[0].pagePath)
    const initPath = 'pages/detail/index?id=42&from=link'
    expect(getInitOptions({ ...config, initPath, initParams: { id: 43 } }))
      .toEqual({ path: pages[2].pagePath, query: { id: 43, from: 'link' } })
    expect(stack({ initPath }).initialRouteName).toBe(pages[2].name)
    expect(stack({ initPath: '/missing' }).initialRouteName).toBe('tabNav')
  })
  it('keeps hidden Taro pages mounted even when the host enables screen freezing', () => {
    expect(stack({}).screenOptions.freezeOnBlur).toBe(false)
    expect(stack({ htyfConfig: { screenOptions: { freezeOnBlur: true } } }).screenOptions.freezeOnBlur).toBe(true)
  })
  it('suppresses the shared navigator bar only in custom mode, preserving tab routes', () => {
    vi.stubGlobal('__taroTabBarIconConfig', { tabItems: [], tabBarVisible: true })
    const tabs = (custom: boolean) => stack({ tabBar: { ...tabBar, custom } }).children[0].props.children({}).props
    expect(tabs(false).tabBar({}).type).toBe('TabBar')
    expect(tabs(true).tabBar({})).toBeNull()
    expect(tabs(true).children.map(s => s.props.name)).toEqual(pages.slice(0, 2).map(p => p.name))
  })
  it('synchronizes current and newly mounted custom bars and removes subscriptions', async () => {
    vi.stubGlobal('__taroTabBarIconConfig', { tabItems: [], tabBarVisible: true })
    const a = vi.fn(), b = vi.fn()
    const offA = watchTabBarVisibility(a)
    await hideTabBar()
    const offB = watchTabBarVisibility(b)
    offA()
    await showTabBar()
    offB()
    expect(a.mock.calls).toEqual([[true], [false]])
    expect(b.mock.calls).toEqual([[false], [true]])
  })
  it('applies entryPagePath to the actual tab navigator', () => {
    vi.stubGlobal('__taroTabBarIconConfig', { tabItems: [] })
    const root = stack({ entryPagePath: pages[1].pagePath })
    expect(root.initialRouteName).toBe('tabNav')
    expect(root.children[0].props.children({}).props.initialRouteName).toBe(pages[1].name)
  })
  it('rejects before navigation is ready and calls fail and complete once', async () => {
    const fail = vi.fn(), success = vi.fn(), complete = vi.fn()
    await expect(switchTab({ url: pages[0].pagePath, fail, success, complete })).rejects.toThrow('switchTab:fail')
    expect(fail).toHaveBeenCalledOnce()
    expect(complete).toHaveBeenCalledOnce()
    expect(success).not.toHaveBeenCalled()
  })
  it('rejects invalid transitions without dispatching them', async () => {
    const dispatch = mount()
    await expect(navigateTo({ url: pages[0].pagePath })).rejects.toThrow('navigateTo:fail')
    await expect(switchTab({ url: pages[2].pagePath })).rejects.toThrow('switchTab:fail')
    await expect(navigateBack({ delta: -1 })).rejects.toThrow('navigateBack:fail')
    expect(dispatch).not.toHaveBeenCalled()
  })
  it('resolves relative URLs and resets a stack atomically', async () => {
    const dispatch = mount()
    await navigateTo({ url: '../detail/index?q=a%20b' })
    expect(dispatch).toHaveBeenCalledWith({ type: 'PUSH', name: pages[2].name, params: { q: 'a b' } })
    dispatch.mockClear()
    await reLaunch({ url: pages[2].pagePath })
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'RESET', payload: { index: 0, routes: [{ name: pages[2].name, params: {} }] } })
  })
  it.each([switchTab, reLaunch])('can build the JS stack back link after %s to a tab', async open => {
    const dispatch = mount()
    const linking = createRouter(config, {}).props.linking.config
    for (const query of ['', '?q=a%20b&q=c']) {
      await open({ url: pages[1].pagePath + query })
      const action = dispatch.mock.lastCall![0]
      const tab = action.type === 'RESET' ? action.payload.routes[0] : action.payload
      expect(tab).toEqual({ name: 'tabNav', params: { screen: pages[1].name, params: query ? { q: ['a b', 'c'] } : {} } })
      expect(() => getPathFromState({ routes: [tab] }, linking)).not.toThrow()
    }
  })
})

it('reports unknown paths to the app without matching a similarly named screen', async () => {
  const dispatch = mount()
  const onUnhandledAction = vi.fn()
  createRouter(config, { onUnhandledAction })
  const path = '/pages-detail-index?from=shortcut'
  await expect(navigateTo({ url: path })).rejects.toMatchObject({ errMsg: expect.stringContaining('page not found') })
  expect(onUnhandledAction).toHaveBeenCalledWith({ path, query: { from: 'shortcut' } })
  expect(dispatch).not.toHaveBeenCalled()
})

it('restores only the latest route over the home or tab root and never reuses the saved query as screen defaults', () => {
  for (const tabs of [undefined, tabBar]) {
    const options = { ...config, tabBar: tabs, restoreLatest: true, initPath: '/pages/detail/index', initParams: { id: '42' } }
    const root = createRouter(options, {})
    expect(root.props.initialState).toEqual({ index: 1, routes: [
      { name: tabs ? 'tabNav' : pages[0].name }, { name: pages[2].name, params: { id: '42' } }
    ] })
    const screens = root.props.children.props.children
    const detail = tabs ? screens[1][0] : screens[2]
    expect(detail.props.initialParams).toEqual({})
    expect(createRouter({ ...options, restoreLatest: false }, {}).props.initialState).toBeUndefined()
  }
})
