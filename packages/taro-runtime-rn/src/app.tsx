// @ts-nocheck
import { Provider as TCNProvider } from '@htyf-mp/taro-components-rn'
import { EventChannel } from '@tarojs/shared'
import React, { Component, ComponentProps, createElement, createRef, forwardRef } from 'react'
import { RootSiblingParent } from 'react-native-root-siblings'

import { appErrors, runLifecycle } from './appErrors'
import { copyReferrer, dispatchAppEvent, releaseAppEvents, setEntry } from './appEvents'
import { prepareExitState } from './exitState'
import { Current } from './current'
import { traceLifecycle } from './diagnostics'
import { AppInstance, PageLifeCycle } from './instance'
import { getPageInstance, subscribePageEvents } from './page'
import { appPerformance, releaseStandalonePerformance } from './performance'
import { createRouter, getInitOptions, getRouteEventChannel } from './router'
import { RNAppConfig } from './types/index'
import { HOOKS_APP_ID, isFunction } from './utils'
// @ts-ignore
export function isClassComponent (component): boolean {
  return (
    isFunction(component?.render) || !!component?.prototype?.isReactComponent || component?.prototype instanceof Component
  )
}

let launchOptions = { path: '', query: {} }

export function getLaunchOptionsSync () {
  const result = { ...launchOptions, query: { ...launchOptions.query } }
  if (result.referrerInfo) result.referrerInfo = copyReferrer(result.referrerInfo)
  return result
}

function getInitialProps (props) {
  // MPCore mounts <App /> without props, while standalone RN passes initPath/initParams.
  const client = globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const host = client?.getLaunchOptionsSync?.() ?? client?.launchOptions
  const path = props.initPath ?? host?.path
  const query = props.initParams ?? host?.query
  const entry = {}
  if (props.initPath == null && typeof host?.scene === 'number') entry.scene = host.scene
  if (props.initPath == null && host?.referrerInfo?.appId) {
    entry.scene = host.scene
    entry.referrerInfo = copyReferrer(host.referrerInfo)
    entry.apiCategory = host.apiCategory
  }
  return {
    entry,
    initPath: typeof path === 'string' ? path : '',
    initParams: query && typeof query === 'object' && !Array.isArray(query) ? query : {}
  }
}

export function createReactNativeApp (AppEntry: any, config: RNAppConfig, FirstPage: any) {
  const singleMode = config?.appConfig?.htyf?.singleMode ?? false
  const needNavigate = config.pageList.length !== 1 || !singleMode
  if (needNavigate) {
    getRouteEventChannel(EventChannel.routeChannel)
  }
  const routerConfig: any = {
    tabBar: config.appConfig.tabBar,
    pages: config.pageList,
    entryPagePath: config.appConfig.entryPagePath,
    window: config.appConfig.window,
    linkPrefix: config.appConfig.linkPrefix || [],
    htyfConfig: config.appConfig.htyf || {}
  }

  const appRef = createRef<AppInstance>()
  const isReactComponent = isClassComponent(AppEntry)
  let entryComponent: any = AppEntry
  if (!isReactComponent) {
    entryComponent = forwardRef((props, ref) => {
      return <AppEntry forwardRef={ref} {...props} />
    })
  }
  // @ts-ignore
  const NewAppComponent = (AppComponent) => {
    return class Entry extends Component<any, any> {
      // @ts-ignore
      constructor (props) {
        super(props)
        this.timeline = appPerformance()
        const { entry, ...initial } = getInitialProps(props)
        this.closeExitState = prepareExitState(appInst, config, initial, !!entry.referrerInfo)
        this.routerConfig = { ...routerConfig, ...initial }
        launchOptions = needNavigate
          ? getInitOptions(this.routerConfig)
          : { path: config.pageList[0].pagePath, query: this.routerConfig.initParams }
        launchOptions = { ...launchOptions, ...entry }
        setEntry(launchOptions)
      }

      componentDidMount () {
        this.unsubscribe = subscribePageEvents()
        this.errors = appErrors()
        const app = appRef.current
        if (isReactComponent && typeof app?.onError === 'function') {
          this.removeError = this.errors.subscribeError(message => app.onError(message))
        }
        if (isReactComponent && typeof app?.onUnhandledRejection === 'function') {
          this.removeRejection = this.errors.subscribeRejection(event => app.onUnhandledRejection(event))
        }
        const options = getLaunchOptionsSync()
        triggerAppLifecycle('onLaunch', options)
        triggerAppLifecycle('componentDidShow', getLaunchOptionsSync())
      }

      componentWillUnmount () {
        this.closeExitState?.()
        this.unsubscribe?.()
        this.removeError?.()
        this.removeRejection?.()
        if (Current.app === appInst) {
          this.errors?.clear()
          releaseStandalonePerformance(this.timeline)
          releaseAppEvents()
        }
      }

      // 导航onUnhandledAction
      // @ts-ignore
      onUnhandledAction (options) {
        triggerAppLifecycle('onPageNotFound', options)
      }

      render () {
        const props: ComponentProps<any> | null = null

        const appProps = {
          ...props,
          ...this.props
        }

        let routerOptions: any = {}
        if (needNavigate) {
          routerOptions = {
            onUnhandledAction: this.onUnhandledAction
          }
        }

        const child = needNavigate
          ? createRouter(this.routerConfig, routerOptions)
          : createElement(FirstPage, { ...this.props, route: { key: 'single', params: this.routerConfig.initParams } })

        return createElement(
          RootSiblingParent,
          null,
          createElement(
            TCNProvider,
            { ...this.props },
            createElement(AppComponent, { ...appProps, ref: appRef }, child)
          )
        )
      }
    }
  }

  const App = NewAppComponent(entryComponent)

  // 与小程序端实例保持一致
  const appInst = Object.create(
    {},
    {
      config: {
        writable: true,
        enumerable: true,
        configurable: true,
        value: config.appConfig
      },
      onLaunch: {
        enumerable: true,
        writable: true,
        // @ts-ignore
        value (options) {
          triggerAppLifecycle('onLaunch', options)
        }
      },
      onShow: {
        enumerable: true,
        writable: true,
        // @ts-ignore
        value (options) {
          triggerAppLifecycle('componentDidShow', options)
        }
      },
      onHide: {
        enumerable: true,
        writable: true,
        value (options: unknown) {
          triggerAppLifecycle('componentDidHide', options)
        }
      },
      onError: {
        enumerable: true, writable: true,
        value (error) { if (Current.app === appInst) appErrors().reportError(error) }
      },
      onUnhandledRejection: {
        enumerable: true, writable: true,
        value (event) { if (Current.app === appInst) appErrors().reportRejection(event.reason, event.promise) }
      },
      onPageNotFound: {
        enumerable: true,
        writable: true,
        // @ts-ignore
        value (options) {
          triggerAppLifecycle('onPageNotFound', options)
        }
      }
    }
  )

  function triggerAppLifecycle (lifecycle: keyof PageLifeCycle | keyof AppInstance, ...args) {
    traceLifecycle('App', String(lifecycle))
    dispatchAppEvent(lifecycle, args[0])
    const app = appRef.current
    if (isReactComponent) {
      if (typeof app?.[lifecycle] === 'function') runLifecycle(app[lifecycle], app, args)
    } else {
      const callbacks = getPageInstance(HOOKS_APP_ID)?.[lifecycle]
      if (Array.isArray(callbacks)) {
        callbacks.forEach(cb => runLifecycle(cb, app, args))
      }
    }
  }

  Current.app = appInst
  return App
}

export function getApp (): any {
  return Current.app
}
