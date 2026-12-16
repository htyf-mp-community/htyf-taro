import { camelCase } from 'lodash'
import * as React from 'react'

import { navigationRef } from './rootNavigation'
import { openSource } from './openContainer'
import { getTabBarPages, getTabVisible } from './utils/index'
import { PageNavigation } from './view/PageNavigation'

interface PageProps {
  navigation: any
  currentPath: string
  pageConfig: any
  children: React.ReactNode
}

const globalAny: any = global

export function homePath (config, currentPath: string) {
  const pages = config?.pageList ?? []
  const entry = config?.appConfig?.entryPagePath?.replace(/^\//, '')
  const home = pages.find(page => page.pagePath.replace(/^\//, '') === entry) ?? pages[0]
  if (home && home.pagePath.replace(/^\//, '') !== currentPath.replace(/^\//, '')) return home.pagePath
}

export class PageProvider extends React.Component<any> {
  constructor (props: PageProps) {
    super(props)
    // setOptions  在导航navigationRef 并没有暴露出来
    if (navigationRef && navigationRef?.current) {
      navigationRef.current.setOptions = this.props.navigation.setOptions
    }
    this.handleConfig()
  }

  componentDidMount (): void {
    const { navigation } = this.props
    if (navigation) {
      this.unSubscribleFocus = this.props.navigation.addListener('focus', () => {
        if (navigationRef && navigationRef?.current) {
          navigationRef.current.setOptions = navigation.setOptions
        }
        // 若是tabBar页面，确保tabbar内容最新
        if (this.isTabBarPage()) {
          const tabBarVisible = getTabVisible()
          navigation.setOptions({
            tabBarVisible: tabBarVisible
          })
        }
      })
    }
  }

  componentWillUnmount (): void {
    if (this.unSubscribleFocus) { this.unSubscribleFocus() }
  }

  handleConfig () {
    const { navigation, pageConfig } = this.props
    if (navigation && navigation.setOptions) {
      const config = globalAny.__taroAppConfig?.appConfig || {}
      const winOptions = config.window || {}
      const winRnOptions = config.htyf || {} // 全局的rn config
      // 多个config的优先级问题，页面rnConfig> 页面config > app.config中rnConfig > app.config.window
      const winScreenOptions = this.isTabBarPage() ? {} : (winRnOptions?.screenOptions || {})
      const { title = '', headerTintColor = '', headerStyle = {}, headerShown = true } = winScreenOptions

      const winRnTitle = this.isTabBarPage() ? winRnOptions?.options?.title || '' : title

      const headerTitle = pageConfig.navigationBarTitleText || winRnTitle || winOptions?.navigationBarTitleText || ''
      const color = pageConfig.navigationBarTextStyle || headerTintColor || winOptions?.navigationBarTextStyle || 'white'
      const bgColor = pageConfig.navigationBarBackgroundColor || headerStyle?.backgroundColor || winOptions?.navigationBarBackgroundColor || '#000000'
      let showHeader = headerShown
      if (winOptions.navigationStyle) {
        showHeader = winOptions.navigationStyle !== 'custom'
      }
      if (pageConfig.navigationStyle) {
        showHeader = pageConfig.navigationStyle !== 'custom'
      }

      const rnConfig = pageConfig?.htyf || {}
      const screenOptions = rnConfig.screenOptions || {}
      const screenHeaderStyle = screenOptions?.headerStyle || {}

      screenOptions.headerStyle = Object.assign({}, {
        backgroundColor: bgColor,
        shadowOffset: { width: 0, height: 0 },
        borderWidth: 0,
        elevation: 0,
        shadowOpacity: 1,
        borderBottomWidth: 0
      }, screenHeaderStyle)
      const navBarParams = Object.assign({ ...winScreenOptions }, {
        title: headerTitle,
        headerShown: showHeader,
        headerTintColor: color
      }, screenOptions)
      // The transparent presentation must keep the previous page visible.
      // Do not reapply the app's default stack animation to a container push.
      if (openSource(this.props.route)) {
        for (const key of ['animation', 'presentation', 'gestureEnabled', 'cardStyleInterpolator',
          'contentStyle', 'cardStyle', 'detachPreviousScreen']) delete navBarParams[key]
      }
      if (navBarParams.headerShown && !('headerLeft' in navBarParams) && !navBarParams.header && !this.isTabBarPage()) {
        this.home = homePath(globalAny.__taroAppConfig, this.props.currentPath)
      }
      // 页面的config
      if (pageConfig) {
        navigation.setOptions(navBarParams)
      }
    }
  }

  isTabBarPage (): boolean {
    const { currentPath = '' } = this.props
    const tabPages = getTabBarPages()
    return !!((tabPages.length > 0 && tabPages.indexOf(camelCase(currentPath)) !== -1))
  }

  private unSubscribleFocus
  private home?: string

  render () {
    const { children, navigation, route, pageReturn } = this.props
    if (!pageReturn) return children
    return React.createElement(React.Fragment, null,
      React.createElement(PageNavigation, { control: pageReturn, navigation, routeKey: route.key, home: this.home }),
      children)
  }
}
