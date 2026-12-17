import {
  QueryContext, QueryScope, MediaWindows, measurePageNode, PageMetaContext, type PageAppearance, type PageMetaHost
} from '@htyf-mp/taro-components-rn'
import { EventChannel } from '@tarojs/shared'
import { Component, Context, createContext, createElement, createRef, forwardRef, RefObject } from 'react'
import { AppState, Dimensions, RefreshControl, ScrollView, View } from 'react-native'

import { isClassComponent } from './app'
import { appErrors, runLifecycle } from './appErrors'
import { bindComponents } from './asyncComponents'
import { consumeExitState, saveExitState } from './exitState'
import { Current } from './current'
import { getEnterOptionsSync } from './appEvents'
import { setAdPage, traceLifecycle } from './diagnostics'
import { Instance, PageInstance } from './instance'
import { appPerformance } from './performance'
import { createPageReturn, getCurrentRoute, isTabPage, navigateBack as popRoute, PageProvider, reLaunch, rnNavigationRef, watchTabBarVisibility } from './router'
import {
  BackgroundOption,
  BaseOption,
  CallbackResult,
  HooksMethods,
  PageConfig,
  ScrollOption,
  TextStyleOption
} from './types/index'
import { EMPTY_OBJ, getPageStr, incrementId, isArray, isFunction } from './utils'

const compId = incrementId()

// 页面实例
const instances = new Map<string, Instance>()

// 对标小程序的实例
const pagesObj = new Map<string, PageInstance>()
const scopes = new WeakMap<PageInstance, QueryScope>()

// A route can appear more than once on the stack. Bind actions to the actual page.
interface PageActions {
  pageReturn?: import('@htyf-mp/taro-router-rn').PageReturn
  refresh(value: boolean): void
  update(style: PageAppearance): void
  scroll(top: number, duration: number): void
  viewportTop(): Promise<number>
  resize(detail: object): void
}
const pageActions = new WeakMap<PageInstance, PageActions>()

function activeScope () {
  const scope = Current.page && scopes.get(Current.page)
  return scope ?? new QueryScope()
}

export function getCameraLocator (id?: string): ReturnType<QueryScope['cameraLocator']> {
  return activeScope().cameraLocator(id)
}

// Shared by all pages of this application, never by the host's other bundles.
const mediaWindows = new MediaWindows()
export function hasMediaWindow () { return mediaWindows.active() }

export function getLivePusherLocator () {
  const { players } = activeScope()
  return () => players.publisher()
}

export function getLivePlayerLocator (id: string, component?: object) {
  const scope = component && scopes.get(component as PageInstance)
  return (scope || activeScope()).players.locate(id)
}

export function getVideoLocator (id: string): ReturnType<QueryScope['videoLocator']> {
  return activeScope().videoLocator(id)
}

export function getMapLocator (id: string): ReturnType<QueryScope['mapLocator']> {
  return activeScope().mapLocator(id)
}

export function pageFonts (): QueryScope['fonts'] | undefined {
  return Current.page ? scopes.get(Current.page)?.fonts : undefined
}

export function selectedTextRange () {
  return activeScope().selectedTextRange()
}

export function getCanvasNode (...args: Parameters<QueryScope['canvas']>): ReturnType<QueryScope['canvas']> {
  return activeScope().canvas(...args)
}

export function createAudioContext (id: string): ReturnType<QueryScope['audioContext']> {
  return activeScope().audioContext(id)
}

export function createSelectorQuery (): ReturnType<QueryScope['query']> {
  return activeScope().query()
}

export function navigateBack (options: BaseOption & { delta?: number } = {}): Promise<CallbackResult> {
  const delta = options?.delta ?? 1
  const scope = Current.page && scopes.get(Current.page)
  if (!Number.isInteger(delta) || delta < 1 || !scope?.layers?.back()) return popRoute(options)
  const result = { errMsg: 'navigateBack:ok' }
  return new Promise(resolve => {
    options?.success?.(result)
    options?.complete?.(result)
    resolve(result)
  })
}

export function createIntersectionObserver (
  component?: Parameters<QueryScope['intersectionObserver']>[0],
  options?: Parameters<QueryScope['intersectionObserver']>[1]
): ReturnType<QueryScope['intersectionObserver']> {
  return activeScope().intersectionObserver(component, options)
}

export function createMediaQueryObserver (): ReturnType<QueryScope['mediaObserver']> {
  return activeScope().mediaObserver()
}

function setPageObject (inst: PageInstance, id: string): void {
  pagesObj.set(id, inst)
}

function getPageObject (id: string): PageInstance | void {
  return pagesObj.get(id)
}

export function injectPageInstance (inst: Instance, id: string): void {
  instances.set(id, inst)
}

export function getPageInstance (id: string): Instance | undefined {
  return instances.get(id)
}
// @ts-ignore
function getLifecyle (instance, lifecyle) {
  return instance[lifecyle]
}

function safeExecute (path: string, lifecycle: keyof Instance, ...args: unknown[]) {
  const instance = instances.get(path)
  if (instance == null) {
    return
  }
  const func = getLifecyle(instance, lifecycle)

  if (isArray(func)) {
    const res = func.map((fn) => runLifecycle(fn, instance, args))
    return res[0]
  }
  if (!isFunction(func)) {
    return
  }

  return runLifecycle(func, instance, args)
}

const globalAny: any = global
export let PageContext: Context<string> = EMPTY_OBJ

// Native AppState and a nested mini-program can independently hide this page.
type Reentry = { scene: number, apiCategory: string, referrerInfo: Record<string, unknown> }
type NavigationClient = { subscribeMiniProgramVisibility?: (notify: (entry?: Reentry) => void) => () => void }

function showProgram (entry?: Reentry) {
  const { page, app, router } = Current
  const previous = getEnterOptionsSync()
  app?.onShow?.({
    path: router?.path || previous.path,
    query: router?.params ?? previous.query,
    ...entry
  })
  if (page && !page.__isReactComponent && page.__safeExecute) page.__safeExecute('componentDidShow')
  else page?.onShow?.()
}

function hideProgram () {
  const { page, app } = Current
  if (page && !page.__isReactComponent && page.__safeExecute) page.__safeExecute('componentDidHide')
  else page?.onHide?.()
  app?.onHide?.()
  saveExitState()
}

// 屏幕宽高发生变化
function onDimensionsChange ({ window }: { window: ReturnType<typeof Dimensions.get> }) {
  const { page } = Current
  if (!page) return
  const screen = Dimensions.get('screen')
  pageActions.get(page)?.resize({
    deviceOrientation: window.width > window.height ? 'landscape' : 'portrait',
    size: { windowWidth: window.width, windowHeight: window.height, screenWidth: screen.width, screenHeight: screen.height }
  })
  if (!page.__isReactComponent && page.__safeExecute) {
    page.__safeExecute('onResize', { size: window })
  } else {
    if (page.onResize) {
      page.onResize({ size: window })
    }
  }
}

export function subscribePageEvents () {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: NavigationClient }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  // iOS enters inactive while presenting Core NFC and other system sheets.
  // Preserve the previous visibility until the app actually enters or leaves the background.
  let foreground = AppState.currentState !== 'background'
  let covered = false
  let pending: Reentry | undefined
  function update (active: boolean, hidden: boolean, entry?: Reentry) {
    const visible = foreground && !covered
    foreground = active
    covered = hidden
    if (entry) pending = entry
    if (foreground && !covered) {
      if (!visible || pending) {
        const next = pending
        pending = undefined
        showProgram(next)
      }
    } else if (visible) hideProgram()
  }
  const release = client?.subscribeMiniProgramVisibility?.(entry => update(foreground, !entry, entry))
  const state = AppState.addEventListener('change', next => {
    if (next === 'active' || next === 'background') update(next === 'active', covered)
  })
  const size = Dimensions.addEventListener('change', onDimensionsChange)
  return () => {
    release?.()
    state.remove()
    size.remove()
  }
}

export function getTabBar<T> (page: Pick<PageInstance, 'getTabBar'> | null): T | undefined {
  return page?.getTabBar?.() as T | undefined
}

export function createPageConfig (Page: any, pageConfig: PageConfig, CustomTabBar?: any): any {
  const h = createElement
  const pagePath = pageConfig.pagePath.replace(/^\//, '') || ''

  const isReactComponent = isClassComponent(Page)
  if (PageContext === EMPTY_OBJ) {
    PageContext = createContext('')
  }

  let ScreenPage = Page
  if (!isReactComponent) {
    ScreenPage = forwardRef((props, ref) => {
      return h(Page, { forwardRef: ref, ...props }, null)
    })
  }

  const WrapScreen = (Screen: any) => {
    return class PageScreen extends Component<any, any> {
      static readonly restartStrategy = pageConfig.restartStrategy
      private readonly exitState = consumeExitState(pagePath)
      screenRef: RefObject<any>
      private readonly tabBarRef = CustomTabBar ? createRef<unknown>() : undefined
      private unwatchTabBar?: () => void
      pageScrollView: RefObject<any>
      unSubscribleBlur: any
      unSubscribleFocus: any
      unSubscribleTabPress: any
      pageId: string
      queryScope = new QueryScope()
      private refreshing = false
      private metaListener?: Parameters<PageMetaHost['listen']>[0]
      private cancelScroll?: () => void
      private disposed = false
      private readonly createdAt = Date.now()
      private readonly timeline = appPerformance()
      private readonly shareClient = globalAny.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
      private pageReturn = this.props.navigation ? createPageReturn?.() : undefined
      private meta: PageMetaHost = {
        appearance: value => {
          if (!this.disposed) this.setState({ meta: value, edge: undefined })
        },
        listen: fn => {
          this.metaListener = fn
          return () => { if (this.metaListener === fn) this.metaListener = undefined }
        },
        scroll: (top, duration, done) => {
          if (!this.pageScrollView.current) return () => {}
          return this.scrollTo(top, duration, done)
        }
      }
      // @ts-ignore
      isPageReady: boolean

      constructor(props: any) {
        super(props)
        const refreshStyle = globalAny?.__taroRefreshStyle ?? {}
        const backgroundTextStyle =
          pageConfig.backgroundTextStyle || globalAny.__taroAppConfig?.appConfig?.window?.backgroundTextStyle || 'dark'
        this.state = {
          meta: {},
          tabBarVisible: true,
          refreshing: false, // 刷新指示器
          textColor: refreshStyle.textColor || (backgroundTextStyle === 'dark' ? '#000000' : '#ffffff'),
          backgroundColor: refreshStyle.backgroundColor || '#ffffff'
        }
        this.screenRef = createRef<Instance>()
        this.pageScrollView = createRef()
        this.pageId = `taro_page_${compId()}`
        this.setPageInstance()
      }

      componentDidMount () {
        this.disposed = false
        if (CustomTabBar) {
          this.unwatchTabBar = watchTabBarVisibility?.(tabBarVisible => {
            this.setState(state => state.tabBarVisible === tabBarVisible ? null : { tabBarVisible })
          })
        }
        const { navigation, route } = this.props
        // 实现 useLoad hook
        // handleHooksEvent 在组件构造函数中调用不生效，只能在挂载之后进行调用
        this.handleHooksEvent('onLoad', route?.params ?? {})
        if (navigation) {
          this.unSubscribleTabPress = navigation.addListener('tabPress', () => this.onTabItemTap())
          this.unSubscribleFocus = navigation.addListener('focus', () => this.onFocusChange())
          this.unSubscribleBlur = navigation.addListener('blur', () => this.onBlurChange())
          // 如果是tabbar页面，因为tabbar是懒加载的，第一次点击事件还未监听，不会触发，初始化触发一下
          const lazy = globalAny.__taroAppConfig?.appConfig?.htyf?.tabOptions?.lazy ?? true
          if (!CustomTabBar && isTabPage() && lazy) {
            this.onTabItemTap()
          }
        } else {
          this.onFocusChange()
        }
      }

      componentDidCatch (error: Error) {
        // Notify the owning app while its lifecycle listeners are still mounted.
        // The outer host error boundary still owns recovery and restart.
        appErrors().reportError(error)
        throw error
      }

      componentWillUnmount () {
        this.disposed = true
        this.unwatchTabBar?.()
        this.pageReturn?.dispose()
        this.cancelScroll?.()
        this.metaListener = undefined
        const { navigation, route } = this.props
        if (navigation) {
          this.unSubscribleTabPress()
          this.unSubscribleBlur()
          this.unSubscribleFocus()
        }
        const key = route?.key ?? ''
        try {
          this.handleHooksEvent('onUnload')
        } finally {
          this.shareClient?.setMiniProgramSharePage?.(this.pageId, 'unload')
          setAdPage(this.pageId, 'unload')
          this.queryScope.dispose()
          instances.delete(this.pageId)
          if (Current.page === pagesObj.get(key)) {
            Current.page = null
            Current.router = null
          }
          pagesObj.delete(key)
        }
      }

      setPageInstance () {
        const pageRef = this.screenRef
        const tabBarRef = this.tabBarRef
        const pageId = this.pageId
        const { params = {}, key = '' } = this.props.route ?? {}
        this.queryScope.players.windows = mediaWindows
        this.queryScope.routeKey = key
        const appConfig = globalAny.__taroAppConfig?.appConfig
        if (!this.queryScope.nativeComponents && !this.queryScope.asyncComponents &&
            (appConfig?.__htyfUsingComponents || pageConfig.__htyfUsingComponents ||
             appConfig?.__htyfAsyncComponents || pageConfig.__htyfAsyncComponents)) {
          bindComponents(this.queryScope, appConfig ?? {}, pageConfig)
        }
        // 和小程序的page实例保持一致
        const inst: PageInstance = {
          config: pageConfig,
          exitState: this.exitState,
          onSaveExitState () {
            const page = pageRef.current
            return isFunction(page?.onSaveExitState)
              ? runLifecycle(page.onSaveExitState, page, [])
              : safeExecute(pageId, 'onSaveExitState')
          },
          route: pagePath,
          options: params,
          getTabBar: () => tabBarRef?.current ?? undefined,
          __isReactComponent: isReactComponent,
          __safeExecute (lifecycle, ...rest) {
            safeExecute(pageId, lifecycle, ...rest)
          },
          onReady () {
            const page = pageRef.current
            if (page != null && isFunction(page.componentDidMount)) {
              runLifecycle(page.componentDidMount, page, [])
            } else {
              safeExecute(pageId, 'onReady')
            }
          },
          onShow () {
            const page = pageRef.current
            if (page != null && isFunction(page.componentDidShow)) {
              runLifecycle(page.componentDidShow, page, [])
            } else {
              safeExecute(pageId, 'componentDidShow')
            }
          },
          onHide () {
            const page = pageRef.current
            if (page != null && isFunction(page.componentDidHide)) {
              runLifecycle(page.componentDidHide, page, [])
            } else {
              safeExecute(pageId, 'componentDidHide')
            }
          },
          onPullDownRefresh () {
            const page = pageRef.current
            if (page != null && isFunction(page.onPullDownRefresh)) {
              runLifecycle(page.onPullDownRefresh, page, [])
            } else {
              safeExecute(pageId, 'onPullDownRefresh')
            }
          },
          onReachBottom () {
            const page = pageRef.current
            if (page != null && isFunction(page.onReachBottom)) {
              runLifecycle(page.onReachBottom, page, [])
            } else {
              safeExecute(pageId, 'onReachBottom')
            }
          },
          onPageScroll (options) {
            const page = pageRef.current
            if (page != null && isFunction(page.onPageScroll)) {
              runLifecycle(page.onPageScroll, page, [options])
            } else {
              safeExecute(pageId, 'onPageScroll', options)
            }
          },
          onResize (options) {
            const page = pageRef.current
            if (page != null && isFunction(page.onResize)) {
              runLifecycle(page.onResize, page, [options])
            } else {
              safeExecute(pageId, 'onResize', options)
            }
          },
          onTabItemTap (options) {
            const page = pageRef.current
            if (page != null && isFunction(page.onTabItemTap)) {
              runLifecycle(page.onTabItemTap, page, [options])
            } else {
              safeExecute(pageId, 'onTabItemTap', options)
            }
          },
          onUnload () {
            const page = pageRef.current
            if (page != null && isFunction(page.componentWillUnmount)) {
              runLifecycle(page.componentWillUnmount, page, [])
            } else {
              safeExecute(pageId, 'onUnload')
            }
          },
          getOpenerEventChannel () {
            return EventChannel.pageChannel
          }
        }
        // 存储对应小程序的实例
        scopes.set(inst, this.queryScope)
        this.queryScope.bindPageMethods(() => [pageRef.current, instances.get(pageId), inst])
        pageActions.set(inst, {
          pageReturn: this.pageReturn,
          refresh: refreshing => {
            if (refreshing) this.onPullDownRefresh()
            else this.stopRefreshing()
          },
          update: patch => this.setState(({ meta }: { meta: PageAppearance }) => ({ meta: { ...meta, ...patch } })),
          scroll: (top, duration) => this.scrollTo(top, duration),
          viewportTop: async () => (await measurePageNode(this.pageScrollView.current))?.top ?? 0,
          resize: detail => this.metaListener?.('resize', detail)
        })
        setPageObject(inst, key)

        Current.router = {
          params: params,
          path: pagePath.startsWith('/') ? pagePath : `/${pagePath}`
        }
        Current.page = inst
        this.shareClient?.setMiniProgramSharePage?.(pageId, 'focus', {
          route: pagePath,
          enableShareAppMessage: pageConfig.enableShareAppMessage,
          enableShareTimeline: pageConfig.enableShareTimeline,
          favorite: () => {
            const detail = { webviewUrl: this.queryScope.webviewUrl?.() ?? '' }
            const title = rnNavigationRef?.current?.getCurrentOptions?.()?.title ||
              pageConfig.navigationBarTitleText || appConfig?.window?.navigationBarTitleText
            const value = isFunction(pageRef.current?.onAddToFavorites)
              ? runLifecycle(pageRef.current.onAddToFavorites, pageRef.current, [detail])
              : safeExecute(pageId, 'onAddToFavorites', detail)
            return { value, title, params }
          },
          openFavorite: (url: string) => reLaunch({ url }),
          hasTimeline: () => {
            const hook: unknown = instances.get(pageId)?.onShareTimeline
            return isFunction(pageRef.current?.onShareTimeline) || isFunction(hook) || (Array.isArray(hook) && hook.length > 0)
          },
          message: (detail: object) => isFunction(pageRef.current?.onShareAppMessage)
            ? runLifecycle(pageRef.current.onShareAppMessage, pageRef.current, [detail])
            : safeExecute(pageId, 'onShareAppMessage', detail),
          timeline: () => isFunction(pageRef.current?.onShareTimeline)
            ? runLifecycle(pageRef.current.onShareTimeline, pageRef.current, [])
            : safeExecute(pageId, 'onShareTimeline')
        })
        setAdPage(this.pageId, 'focus')
      }

      private scrollTo (top: number, duration: number, done?: () => void) {
        const view = this.pageScrollView.current
        if (!view || this.disposed) throw new Error('page cannot scroll')
        if (!Number.isFinite(top) || !Number.isFinite(duration)) throw new Error('invalid scroll options')
        this.cancelScroll?.()
        const start = this.queryScope.scroll.scrollTop
        const target = Math.max(0, top)
        let frame: number | undefined
        const cancel = () => {
          if (frame !== undefined) cancelAnimationFrame(frame)
          if (this.cancelScroll === cancel) this.cancelScroll = undefined
        }
        this.cancelScroll = cancel
        // RN scrollTo only exposes an animated flag. Drive the requested duration explicitly.
        const began = Date.now()
        const tick = () => {
          if (this.cancelScroll !== cancel) return
          const t = duration > 0 && start !== target ? Math.min(1, Math.max(0, Date.now() - began) / duration) : 1
          const y = t === 1 ? target : start + (target - start) * (1 - Math.pow(1 - t, 3))
          view.scrollTo({ x: 0, y, animated: false })
          if (t < 1) frame = requestAnimationFrame(tick)
          else {
            this.cancelScroll = undefined
            done?.()
          }
        }
        tick()
        return cancel
      }

      private runScreen (method: string, ...args: unknown[]) {
        const page = this.screenRef.current
        if (typeof page?.[method] === 'function') runLifecycle(page[method], page, args)
      }

      onFocusChange () {
        // 页面切换，当前instance重新赋值
        this.setPageInstance()
        this.queryScope.players.visible(true)
        try {
          this.handleHooksEvent('componentDidShow')
          // 实现 useReady hook，遵循小程序事件机制，在useDidShow之后触发
          if (!this.isPageReady) {
            this.isPageReady = true
            this.timeline.ready(pagePath, this.createdAt)
            this.handleHooksEvent('onReady')
          }
          this.runScreen('componentDidShow')
        } catch (err) {
          // @ts-ignore
          throw new Error(err)
        }
      }

      onBlurChange () {
        this.queryScope.players.visible(false)
        this.shareClient?.setMiniProgramSharePage?.(this.pageId, 'blur')
        setAdPage(this.pageId, 'blur')
        this.pageReturn?.cancel()
        this.cancelScroll?.()
        try {
          this.handleHooksEvent('componentDidHide')
          this.runScreen('componentDidHide')
        } catch (err) {
          // @ts-ignore
          throw new Error(err)
        }
      }

      // @ts-ignore
      onPageScroll (e) {
        if (!e?.nativeEvent) return
        const { contentOffset } = e.nativeEvent
        const scrollTop = contentOffset.y
        this.queryScope.scroll = {
          scrollTop, scrollLeft: contentOffset.x,
          scrollWidth: e.nativeEvent.contentSize?.width, scrollHeight: e.nativeEvent.contentSize?.height
        }
        this.queryScope.changed()
        const { backgroundColorTop, backgroundColorBottom } = this.state.meta
        if (backgroundColorTop || backgroundColorBottom) {
          const { layoutMeasurement, contentSize } = e.nativeEvent
          const bottom = scrollTop + layoutMeasurement?.height > contentSize?.height
          const edge = scrollTop < 0 ? backgroundColorTop : bottom ? backgroundColorBottom : undefined
          if (this.state.edge !== edge) this.setState({ edge })
        }
        if (scrollTop < 0) return
        this.metaListener?.('scroll', { scrollTop })
        try {
          this.handleHooksEvent('onPageScroll', { scrollTop })
          this.runScreen('onPageScroll', { scrollTop })
        } catch (err) {
          // @ts-ignore
          throw new Error(err)
        }
      }

      // 监听的onMomentumScrollEnd
      // @ts-ignore
      onReachBottom (e) {
        if (!e?.nativeEvent) return
        const { onReachBottomDistance = 50 } = pageConfig
        const { layoutMeasurement, contentSize, contentOffset } = e.nativeEvent
        if (contentOffset?.y + layoutMeasurement?.height + onReachBottomDistance >= contentSize.height) {
          try {
            this.handleHooksEvent('onReachBottom')
            this.runScreen('onReachBottom')
          } catch (err) {
          // @ts-ignore
            throw new Error(err)
          }
        }
      }

      // Programmatic and touch refresh use the same lifecycle and stop explicitly.
      onPullDownRefresh () {
        if (this.refreshing) return
        this.refreshing = true
        this.setState({ refreshing: true })
        try {
          this.handleHooksEvent('onPullDownRefresh')
          this.runScreen('onPullDownRefresh')
        } catch (error) {
          this.stopRefreshing()
          throw error
        }
      }

      private stopRefreshing () {
        this.refreshing = false
        this.setState({ refreshing: false })
      }

      onTabItemTap () {
        try {
          const item = this.getTabItem(pagePath)
          this.handleHooksEvent('onTabItemTap', { ...item })
          this.runScreen('onTabItemTap', item)
        } catch (error) {
          // @ts-ignore
          throw new Error(error)
        }
      }

      handleHooksEvent (method: HooksMethods, options: Record<string, unknown> = {}) {
        traceLifecycle('Page', String(method), pagePath)
        return safeExecute(this.pageId, method, options)
      }

      getTabItem (itemPath: string) {
        const tabBar = globalAny.__taroAppConfig?.appConfig?.tabBar || {}
        if (!tabBar.list) return ''
        let result: Record<string, unknown> = {}
        for (let i = 0; i < tabBar.list.length; i++) {
          const item = tabBar.list[i]
          const path = item.pagePath.replace(/^\//, '') || ''
          if (getPageStr(path) === getPageStr(itemPath)) {
            result = {
              index: i,
              pagePath: path,
              text: item.text
            }
          }
        }
        return result
      }

      isEnablePullDown () {
        const windowOptions = globalAny.__taroAppConfig?.appConfig?.window || {}
        const { enablePullDownRefresh = false } = windowOptions
        return pageConfig?.enablePullDownRefresh ?? enablePullDownRefresh
      }

      refreshPullDown () {
        const { refreshing, meta } = this.state
        const textColor = meta.backgroundTextStyle
          ? meta.backgroundTextStyle === 'dark' ? '#000000' : '#ffffff'
          : this.state.textColor
        return createElement(
          RefreshControl,
          {
            refreshing: refreshing,
            enabled: true,
            titleColor: textColor,
            tintColor: textColor,
            colors: [textColor],
            progressBackgroundColor: meta.backgroundColor ?? this.state.backgroundColor,
            onRefresh: () => this.onPullDownRefresh()
          },
          null
        )
      }

      createPage () {
        if (PageProvider && this.props.navigation) {
          return h(
            PageProvider,
            { currentPath: pagePath, pageConfig, ...this.props, pageReturn: this.pageReturn },
            h(PageContext.Provider, { value: this.pageId }, h(Screen, { ...this.props, ref: this.screenRef }))
          )
        }
        return h(PageContext.Provider, { value: this.pageId }, h(Screen, { ...this.props, ref: this.screenRef }))
      }

      createScrollPage () {
        let bgColor = pageConfig.backgroundColor ? pageConfig.backgroundColor : ''
        const windowOptions = globalAny.__taroAppConfig?.appConfig?.window || {}
        const useNativeStack = globalAny.__taroAppConfig?.appConfig?.htyf?.useNativeStack
        if (!bgColor && windowOptions?.backgroundColor) {
          bgColor = windowOptions?.backgroundColor
        }
        const { meta, edge } = this.state
        bgColor = edge ?? meta.backgroundColor ?? bgColor
        const refresh = this.isEnablePullDown() ? { refreshControl: this.refreshPullDown() } : {}
        return h(
          ScrollView,
          {
            style: [{ flex: 1 }, bgColor ? { backgroundColor: bgColor } : {}],
            contentContainerStyle: [useNativeStack ? {} : { minHeight: '100%' }, meta.rootStyle],
            scrollEnabled: meta.scrollEnabled ?? true,
            onScrollBeginDrag: () => this.cancelScroll?.(),
            ref: this.pageScrollView,
            scrollEventThrottle: 8,
            ...refresh,
            onScroll: (e) => this.onPageScroll(e),
            onMomentumScrollEnd: (e) => this.onReachBottom(e),
            nestedScrollEnabled: true
          },
          this.createPage()
        )
      }

      render () {
        const { disableScroll = false } = pageConfig
        const { meta } = this.state
        const content = disableScroll
          ? h(View, { style: [{ flex: 1, backgroundColor: meta.backgroundColor ?? pageConfig.backgroundColor }, meta.rootStyle] }, this.createPage())
          : this.createScrollPage()
        // Keep the bar outside ScrollView. Its ref and lifecycle belong to this
        // mounted page, even when another tab becomes the current page.
        const body = CustomTabBar
          ? h(View, { style: { flex: 1 } }, content,
            h(View, { style: this.state.tabBarVisible ? undefined : { display: 'none' } },
              h(PageContext.Provider, { value: this.pageId }, h(CustomTabBar, { ref: this.tabBarRef }))))
          : content
        return h(QueryContext.Provider, { value: this.queryScope },
          h(PageMetaContext.Provider, { value: this.meta }, body))
      }
    }
  }

  const pageComponet = WrapScreen(ScreenPage)

  return pageComponet
}

function pageAction (name: string, options: BaseOption, run: (actions: PageActions, page: PageInstance) => void | Promise<void>) {
  const page = Current.page
  const actions = page && pageActions.get(page)
  const result = (async (): Promise<CallbackResult> => {
    try {
      if (!page || !actions) throw new Error('no active page')
      await run(actions, page)
      return { errMsg: name + ':ok' }
    } catch (cause) {
      throw { errMsg: name + ':fail ' + (cause instanceof Error ? cause.message : String(cause)) }
    }
  })()
  void result.then(
    value => { try { options.success?.(value) } finally { options.complete?.(value) } },
    error => { try { options.fail?.(error) } finally { options.complete?.(error) } }
  ).catch(error => console.error(name + ' callback error', error))
  return result
}

function pageReturn (actions: PageActions) {
  if (!actions.pageReturn) throw new Error('page navigation unavailable')
  return actions.pageReturn
}

export function enableAlertBeforeUnload (options: BaseOption & { message: string }): void {
  void pageAction('enableAlertBeforeUnload', options ?? {}, actions => {
    if (typeof options?.message !== 'string') throw new Error('invalid message')
    pageReturn(actions).setMessage(options.message)
  })
}

export function disableAlertBeforeUnload (options: BaseOption = {}): void {
  void pageAction('disableAlertBeforeUnload', options, actions => pageReturn(actions).setMessage())
}

export function hideHomeButton (options: BaseOption = {}) {
  return pageAction('hideHomeButton', options, actions => pageReturn(actions).hideHome())
}

export function startPullDownRefresh (options: BaseOption = {}) {
  return pageAction('startPullDownRefresh', options, actions => actions.refresh(true))
}

export function stopPullDownRefresh (options: BaseOption = {}) {
  return pageAction('stopPullDownRefresh', options, actions => actions.refresh(false))
}

export function pageScrollTo (options: ScrollOption = {}) {
  return pageAction('pageScrollTo', options, async (actions, page) => {
    const { selector, duration = 300, offsetTop = 0 } = options
    let top = options.scrollTop ?? 0
    if (selector) {
      const [[rect], origin] = await Promise.all([
        createSelectorQuery().select(selector).boundingClientRect().exec(),
        actions.viewportTop()
      ])
      if (!rect || typeof rect !== 'object' || !('top' in rect) || Current.page !== page) {
        throw new Error('target not found')
      }
      top = (scopes.get(page)?.scroll.scrollTop ?? 0) + Number(rect.top) - origin + offsetTop
    }
    actions.scroll(top, duration)
  })
}

export function setBackgroundColor (options: BackgroundOption = {}) {
  return pageAction('setBackgroundColor', options, actions => {
    const colors: BackgroundOption = {}
    for (const field of ['backgroundColor', 'backgroundColorTop', 'backgroundColorBottom'] as const) {
      const color = options[field]
      if (color == null) continue
      if (!/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i.test(color)) throw new Error('invalid ' + field)
      colors[field] = color
    }
    if (!Object.keys(colors).length) throw new Error('missing color')
    actions.update(colors)
  })
}

export function setBackgroundTextStyle (options: TextStyleOption) {
  return pageAction('setBackgroundTextStyle', options, actions => {
    const text = options?.textStyle
    if (text !== 'dark' && text !== 'light') throw new Error('invalid textStyle')
    actions.update({ backgroundTextStyle: text })
  })
}

export function getCurrentPages () {
  const pages: PageInstance[] = []
  const config = globalAny.__taroAppConfig
  const single = config?.appConfig?.htyf?.singleMode && config.pageList?.length === 1
  const routes = single ? [] : getCurrentRoute()
  if (routes && routes.length > 0) {
    // @ts-ignore
    routes.forEach((item) => {
      const inst = getPageObject(item)
      inst && pages.push(inst)
    })
  } else {
    // 第一次初始化时，getCurrentRoute会为空
    const inst = Current.page
    inst && pages.push(inst)
  }
  return pages
}
