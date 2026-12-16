import { BaseNavigationContainer, createNavigatorFactory, useNavigationBuilder } from '@react-navigation/core'
import { TabRouter } from '@react-navigation/routers'
import * as React from 'react'
import { act, create } from 'react-test-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import { hideTabBar, showTabBar } from '../../taro-router-rn/src/tabBar'
import { getCurrentInstance } from '../src/current'
import { useDidShow, useTabItemTap } from '../src/hooks'
import { createPageConfig, getTabBar } from '../src/page'

vi.mock('react', async () => {
  const { createRequire } = await import('node:module')
  const react = createRequire(createRequire(import.meta.url).resolve('react-test-renderer'))('react')
  return { ...react, default: react }
})
vi.mock('react-native', () => ({ View: 'View', ScrollView: 'ScrollView' }))
vi.mock('react-native-root-siblings', () => ({ RootSiblingParent: 'Root' }))
vi.mock('@htyf-mp/taro-components-rn', () => ({
  QueryContext: React.createContext(null), PageMetaContext: React.createContext(null),
  MediaWindows: class {}, QueryScope: class {
    players = { visible: vi.fn() }
    bindPageMethods () {}
    dispose () {}
  }
}))
vi.mock('../../taro-router-rn/src/rootNavigation', () => ({ navigationRef: { current: null } }))
vi.mock('../src/router', async () => ({
  watchTabBarVisibility: (await import('../../taro-router-rn/src/tabBar')).watchTabBarVisibility,
  rnNavigationRef: null, PageProvider: null, isTabPage: () => true, createPageReturn: undefined
}))

// Use the real tab router, lazy mounting and focus events without native views.
function Navigator (props) {
  const visited = React.useRef(new Set<string>())
  const { state, descriptors, NavigationContent } = useNavigationBuilder(TabRouter, props)
  visited.current.add(state.routes[state.index].key)
  return <NavigationContent>{state.routes.map(({ key }) =>
    visited.current.has(key) && <React.Fragment key={key}>{descriptors[key].render()}</React.Fragment>
  )}</NavigationContent>
}
const Tab = createNavigatorFactory(Navigator)()
let root: ReturnType<typeof create>
afterEach(() => {
  act(() => root?.unmount())
  vi.unstubAllGlobals()
})

it('binds onShow to each page’s own bar and retains the instance while hidden or unfocused', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('__taroTabBarIconConfig', { tabItems: [], tabBarVisible: true })
  class Bar extends React.Component {
    visits = 0
    render () { return null }
  }
  const tap = vi.fn()
  const shown: string[] = []
  function Page () {
    useTabItemTap(tap)
    useDidShow(() => {
      const page = getCurrentInstance().page!
      const bar = getTabBar<Bar>(page)
      if (bar) bar.visits++
      shown.push(page.route)
    })
    return null
  }
  const Home = createPageConfig(Page, { pagePath: '/home' }, Bar)
  const Profile = createPageConfig(Page, { pagePath: '/profile', disableScroll: true }, Bar)
  const ref = React.createRef<any>()
  await act(async () => {
    root = create(<BaseNavigationContainer ref={ref}>
      <Tab.Navigator>
        <Tab.Screen name='home' component={Home} />
        <Tab.Screen name='profile' component={Profile} />
      </Tab.Navigator>
    </BaseNavigationContainer>)
  })
  const home = getCurrentInstance().page!
  const first = getTabBar<Bar>(home)!
  expect(first).toBeInstanceOf(Bar)
  expect(first.visits).toBe(1)
  expect(home.getTabBar?.()).toBe(first)
  expect(root.root.findByType('ScrollView').findAllByType(Bar)).toHaveLength(0)
  await act(async () => { await hideTabBar() })
  expect(root.root.findByType(Bar).parent?.props.style.display).toBe('none')
  await act(async () => { ref.current.navigate('profile') })
  const profile = getCurrentInstance().page!
  const second = getTabBar<Bar>(profile)!
  expect(second).not.toBe(first)
  expect(second.visits).toBe(1)
  expect(root.root.findAllByType(Bar).map(b => b.parent?.props.style.display)).toEqual(['none', 'none'])
  await act(async () => { await showTabBar() })
  await act(async () => { ref.current.navigate('home') })
  expect(root.root.findAllByType(Bar).map(b => b.parent?.props.style)).toEqual([undefined, undefined])
  expect(getTabBar(getCurrentInstance().page)).toBe(first)
  expect(getTabBar(profile)).toBe(second)
  expect(first.visits).toBe(2)
  expect(shown).toEqual(['home', 'profile', 'home'])
  expect(tap).not.toHaveBeenCalled()
  act(() => root.unmount())
  expect(getTabBar(home)).toBeUndefined()
  expect(getTabBar(profile)).toBeUndefined()
})

it('reads forwarded handles and returns undefined on normal pages and after unmount', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const Bar = React.forwardRef((_, ref) => {
    React.useImperativeHandle(ref, () => ({ select: (index: number) => index }))
    return null
  })
  const Custom = createPageConfig(() => null, { pagePath: '/tab' }, Bar)
  const Normal = createPageConfig(() => null, { pagePath: '/detail' })
  act(() => { root = create(<Custom />) })
  const page = getCurrentInstance().page!
  expect(getTabBar<any>(page).select(1)).toBe(1)
  act(() => root.update(<Normal />))
  expect(getTabBar(page)).toBeUndefined()
  expect(getTabBar(getCurrentInstance().page)).toBeUndefined()
  expect(getTabBar(null)).toBeUndefined()
})
