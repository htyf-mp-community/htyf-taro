import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRouter, getInitOptions } from '../src/router'
import { navigateBack, navigateTo, navigationRef, reLaunch, switchTab } from '../src/rootNavigation'

vi.mock('@react-navigation/native', () => ({
  NavigationContainer: 'NavigationContainer',
  CommonActions: { reset: (state) => ({ type: 'RESET', payload: state }) },
  StackActions: { push: (name, params) => ({ type: 'PUSH', name, params }) }
}))
vi.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => ({ Navigator: 'Stack', Screen: 'Screen' }), CardStyleInterpolators: {}
}))
vi.mock('@react-navigation/native-stack', () => ({}))
vi.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => ({ Navigator: 'Tabs', Screen: 'Tab' })
}))
vi.mock('../src/view/BackButton', () => ({ default: null }))
vi.mock('../src/view/HeadTitle', () => ({ default: null }))
vi.mock('../src/view/TabBar', () => ({ default: null }))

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
describe('HTYF navigation', () => {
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
