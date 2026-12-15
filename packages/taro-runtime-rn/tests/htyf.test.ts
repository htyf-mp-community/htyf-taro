import { afterEach, expect, it, vi } from 'vitest'
import { createReactNativeApp, getLaunchOptionsSync } from '../src/app'
import { createPageConfig, getPageInstance, injectPageInstance } from '../src/page'
import { Current } from '../src/current'

const remove = vi.hoisted(() => vi.fn())
vi.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove }) },
  Dimensions: { addEventListener: () => ({ remove }) }
}))
vi.mock('@htyf-mp/taro-components-rn', () => ({ Provider: 'Provider' }))
vi.mock('react-native-root-siblings', () => ({ RootSiblingParent: 'Root' }))
vi.mock('../src/router', () => ({
  rnNavigationRef: null, getRouteEventChannel: vi.fn(), isTabPage: () => false,
  getInitOptions: ({ initPath, initParams }) => ({ path: initPath, query: initParams })
}))

afterEach(() => { vi.unstubAllGlobals() })

it('reads sandbox launch options when MPCore passes no props and releases native listeners', () => {
  const host = { path: 'pages/test', query: { id: 12 } }
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { getLaunchOptionsSync: () => host })
  const Entry = createReactNativeApp(() => null, { appConfig: {}, pageList: [{ pagePath: '/pages/home' }] } as any, null)
  const instance = new Entry({})
  expect(getLaunchOptionsSync()).toEqual(host)
  instance.componentDidMount()
  instance.componentWillUnmount()
  expect(remove).toHaveBeenCalledTimes(2)
  new Entry({ initPath: 'pages/another', initParams: { id: 13 } })
  expect(getLaunchOptionsSync()).toEqual({ path: 'pages/another', query: { id: 13 } })
})

it('binds the initial page to its hooks before focus and releases them after unload', () => {
  const Screen = createPageConfig(() => null, { pagePath: '/pages/home' })
  const page = new Screen({ route: { key: 'home', params: { id: 1 } } })
  const onResize = vi.fn(), onUnload = vi.fn()
  injectPageInstance({ onResize, onUnload } as any, page.pageId)
  Current.page?.__safeExecute?.('onResize', { width: 42 })
  expect(onResize).toHaveBeenCalledWith({ width: 42 })
  page.componentWillUnmount()
  expect(onUnload).toHaveBeenCalledOnce()
  expect(getPageInstance(page.pageId)).toBeUndefined()
  expect(Current.page).toBeNull()
})
