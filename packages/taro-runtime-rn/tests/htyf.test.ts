import { afterEach, expect, it, vi } from 'vitest'
import { createReactNativeApp, getLaunchOptionsSync } from '../src/app'
import {
  createPageConfig, getLivePusherLocator, getLivePlayerLocator, getPageInstance, injectPageInstance, pageScrollTo, startPullDownRefresh, stopPullDownRefresh,
  setBackgroundColor, setBackgroundTextStyle, navigateBack
} from '../src/page'
import { navigateBack as pop } from '../src/router'
import { getEnterOptionsSync, offAppShow, onAppShow, onAppHide, onPageNotFound } from '../src/appEvents'
import { Current } from '../src/current'
import { createAppPerformance, getPerformance } from '../src/performance'
import { createAppErrors, offError, onError, onUnhandledRejection } from '../src/appErrors'
import { Component } from 'react'

const remove = vi.hoisted(() => vi.fn())
const nativeState = vi.hoisted(() => ({ change: (_state: string) => {} }))
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_key: string, listener: typeof nativeState.change) => {
      nativeState.change = listener
      return { remove }
    }
  },
  Dimensions: { addEventListener: () => ({ remove }) }
}))
vi.mock('@htyf-mp/taro-components-rn', () => ({
  Provider: 'Provider', QueryContext: { Provider: 'QueryProvider' },
  measurePageNode: async () => ({ top: 52 }),
  PageMetaContext: { Provider: 'PageMetaProvider' },
  MediaWindows: class { active () { return false } },
  QueryScope: class {
    players = { visible: vi.fn(), publisher: () => this, locate: (id: string) => () => ({ id, page: this }) }
    scroll = { scrollTop: 0 }
    layers = { back: vi.fn(() => false) }
    changed () {}
    pageMethods?: () => object[]
    bindPageMethods (get: () => object[]) { this.pageMethods = get }
    dispose () { this.pageMethods = undefined }
    query () { return this }
    select (id: string) { return this }
    boundingClientRect () { return this }
    async exec () { return [{ top: 184 }] }
  }
}))
vi.mock('react-native-root-siblings', () => ({ RootSiblingParent: 'Root' }))
vi.mock('../src/router', () => ({
  navigateBack: vi.fn(() => Promise.resolve({ errMsg: 'stack' })),
  rnNavigationRef: null, getRouteEventChannel: vi.fn(), isTabPage: () => false,
  getInitOptions: ({ initPath, initParams }) => ({ path: initPath, query: initParams })
}))

afterEach(() => {
  vi.unstubAllGlobals()
  remove.mockClear()
})

it('logs app and page lifecycle names in order without arguments, page query or scroll data', () => {
  const lifecycle = vi.fn()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { recordMiniProgramLifecycle: lifecycle })
  const Entry = createReactNativeApp(() => null, { appConfig: {}, pageList: [{ pagePath: '/pages/repeated' }] } as any, null)
  const root = new Entry({ initPath: 'pages/repeated', initParams: { secret: 'private' } })
  root.componentDidMount()
  const page = makePage('private')
  page.componentDidMount()
  page.handleHooksEvent('onPageScroll', { scrollTop: 123 })
  page.componentWillUnmount()
  root.componentWillUnmount()
  expect(lifecycle.mock.calls.map(([scope, event]) => scope + '.' + event)).toEqual([
    'App.onLaunch', 'App.onShow', 'Page.onLoad', 'Page.onShow', 'Page.onReady', 'Page.onUnload'
  ])
  expect(lifecycle.mock.calls.filter(([scope]) => scope === 'Page').every(([, , path]) => path === 'pages/repeated')).toBe(true)
  expect(JSON.stringify(lifecycle.mock.calls)).not.toContain('private')
})

it('records launch once, and one render per page instance before onReady', () => {
  const start = Date.now() - 200
  const timeline = createAppPerformance(start)
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { miniProgramPerformance: timeline })
  const perf = getPerformance()
  const first = makePage('a')
  const atReady = vi.fn(() => perf.getEntries().length)
  injectPageInstance({ onReady: atReady } as any, first.pageId)
  first.componentDidMount()
  first.onFocusChange()
  expect(atReady).toHaveReturnedWith(2)
  expect(atReady).toHaveBeenCalledOnce()
  const other = makePage('b')
  other.componentDidMount()
  expect(perf.getEntries().map(e => e.name)).toEqual(['appLaunch', 'firstRender', 'firstRender'])
  const [launch] = perf.getEntriesByType('navigation')
  expect(launch).toMatchObject({ startTime: start, path: 'pages/repeated' })
  expect(launch.duration).toBeGreaterThanOrEqual(200)
  expect(perf.getEntriesByName('firstRender', 'navigation')).toEqual([])
  other.componentWillUnmount()
  first.componentWillUnmount()
  timeline.dispose()
  expect(perf.getEntries()).toEqual([])
})

it('batches selected timings independently from buffer eviction and isolates observer snapshots', async () => {
  const timeline = createAppPerformance(4)
  const perf = timeline.api
  const callback = vi.fn()
  const observer = perf.createObserver(callback)
  expect(observer.supportedEntryTypes).toEqual(['navigation', 'render', 'script'])
  observer.observe({ type: 'script' })
  observer.observe({ type: 'render' })
  timeline.script('main.bundle', 8, 15)
  timeline.ready('pages/list', 10)
  perf.setBufferSize(1)
  expect(callback).not.toHaveBeenCalled()
  await Promise.resolve()
  expect(callback).toHaveBeenCalledOnce()
  const [batch, owner] = callback.mock.calls[0]
  expect(owner).toBe(observer)
  expect(batch.getEntries().map(e => e.name)).toEqual(['evaluateScript', 'firstRender'])
  batch.getEntries()[0].fileList[0] = 'replaced'
  expect(batch.getEntriesByName('evaluateScript')[0]).toMatchObject({ fileList: ['main.bundle'], duration: 7 })
  expect(perf.getEntries().map(e => e.name)).toEqual(['firstRender'])
  observer.observe({ entryTypes: ['navigation'] })
  timeline.route('switchTab', 'pages/cart', 22)
  observer.disconnect()
  observer.observe({ type: 'render' })
  await Promise.resolve()
  expect(callback).toHaveBeenCalledOnce()
  expect(perf.getEntriesByName('route', 'navigation')[0].path).toBe('pages/cart')
  timeline.dispose()
})

it('retains the latest 30 entries and rejects contradictory observer options', async () => {
  const timeline = createAppPerformance()
  const perf = timeline.api
  for (let i = 0; i < 35; i++) timeline.script('chunk-' + i, i, i + 1)
  expect(perf.getEntries()).toHaveLength(30)
  expect(perf.getEntries()[0].fileList).toEqual(['chunk-5'])
  const callback = vi.fn()
  const observer = perf.createObserver(callback)
  for (const value of [{}, null, { type: 'script', entryTypes: ['render'] }, { type: 'unknown' }, { entryTypes: [] }]) {
    expect(() => observer.observe(value as any)).toThrow(TypeError)
  }
  expect(() => perf.setBufferSize(-3)).toThrow(RangeError)
  perf.setBufferSize(0)
  observer.observe({ type: 'script' })
  timeline.script('none', 5, 6)
  expect(perf.getEntries()).toEqual([])
  await Promise.resolve()
  expect(callback).toHaveBeenCalledOnce()
  timeline.dispose()
})

it('keeps App class handlers separate from wx listeners and preserves the original promise', async () => {
  const text = vi.fn(), unhandled = vi.fn(), listener = vi.fn(), rejected = vi.fn()
  const cause = new Error('launch failed')
  const promise = Promise.reject(cause)
  class App extends Component {
    onError = text
    onUnhandledRejection = unhandled
    onLaunch () { throw cause }
    componentDidShow () { return promise }
  }
  const errors = createAppErrors()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { miniProgramErrors: errors })
  const Entry = createReactNativeApp(App, {
    appConfig: { htyf: { singleMode: true } }, pageList: [{ pagePath: '/home' }]
  } as any, () => null)
  const root = new Entry({})
  const entry = root.render().props.children.props.children
  entry.props.ref.current = new App({})
  onError(listener)
  onUnhandledRejection(rejected)
  root.componentDidMount()
  await Promise.resolve()
  expect(listener).toHaveBeenCalledWith(cause)
  expect(text).toHaveBeenCalledWith(cause.stack)
  expect(rejected).toHaveBeenCalledWith({ reason: cause, promise })
  expect(unhandled).toHaveBeenCalledWith({ reason: cause, promise })
  offError()
  Current.app?.onError?.('after off')
  expect(listener).toHaveBeenCalledOnce()
  expect(text).toHaveBeenLastCalledWith('after off')
  root.componentWillUnmount()
  errors.reportError('released')
  expect(text).toHaveBeenCalledTimes(2)
})

it('routes page hook and render errors but still passes render failures to the host boundary', () => {
  const errors = createAppErrors()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { miniProgramErrors: errors })
  const cause = new TypeError('page failed')
  const listener = vi.fn()
  onError(listener)
  const Screen = createPageConfig(() => null, { pagePath: '/pages/detail' })
  const page = new Screen({ route: { key: 'detail' } })
  injectPageInstance({ onLoad: () => { throw cause } } as any, page.pageId)
  page.componentDidMount()
  expect(listener).toHaveBeenCalledWith(cause)
  expect(() => page.componentDidCatch(cause)).toThrow(cause)
  expect(listener).toHaveBeenCalledTimes(2)
  page.componentWillUnmount()
  errors.dispose()
})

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

it('resolves custom tags with page-specific overrides and no eager calls or registry leakage', () => {
  const shared = vi.fn(), override = vi.fn(), item = vi.fn()
  vi.stubGlobal('__taroAppConfig', { appConfig: { __htyfUsingComponents: { card: shared, item } } })
  const A = createPageConfig(() => null, { pagePath: '/a', __htyfUsingComponents: { card: override } })
  const B = createPageConfig(() => null, { pagePath: '/b' })
  const a = new A({ route: { key: 'a' } }), b = new B({ route: { key: 'b' } })
  expect(a.queryScope.nativeComponents.get('card')).toBe(override)
  expect(b.queryScope.nativeComponents.get('card')).toBe(shared)
  expect(a.queryScope.nativeComponents.get('item')).toBe(item)
  expect(a.queryScope.nativeComponents.get('constructor')).toBeUndefined()
  expect(override).not.toHaveBeenCalled()
  expect(shared).not.toHaveBeenCalled()
  b.componentWillUnmount()
  a.componentWillUnmount()
})

it('binds the initial page to its hooks before focus and releases them after unload', () => {
  const Screen = createPageConfig(() => null, { pagePath: '/pages/home' })
  const page = new Screen({ route: { key: 'home', params: { id: 1 } } })
  const onResize = vi.fn(), onUnload = vi.fn()
  injectPageInstance({ onResize, onUnload } as any, page.pageId)
  expect(page.queryScope.pageMethods()).toContain(getPageInstance(page.pageId))
  Current.page?.__safeExecute?.('onResize', { width: 42 })
  expect(onResize).toHaveBeenCalledWith({ width: 42 })
  page.componentWillUnmount()
  expect(page.queryScope.pageMethods).toBeUndefined()
  expect(onUnload).toHaveBeenCalledOnce()
  expect(getPageInstance(page.pageId)).toBeUndefined()
  expect(Current.page).toBeNull()
})

it('keeps the page visible under a Core NFC sheet and hides it only on background', () => {
  const Entry = createReactNativeApp(() => null, { appConfig: {}, pageList: [{ pagePath: '/pages/repeated' }] } as any, null)
  const root = new Entry({})
  const screen = makePage('nfc')
  const stopDiscovery = vi.fn(), resume = vi.fn()
  injectPageInstance({ componentDidHide: [stopDiscovery], componentDidShow: [resume] } as any, screen.pageId)
  const hide = vi.fn(), show = vi.fn()
  onAppHide(hide)
  onAppShow(show)
  screen.componentDidMount()
  root.componentDidMount()
  resume.mockClear()
  show.mockClear()
  try {
    nativeState.change('inactive')
    nativeState.change('active')
    expect(stopDiscovery).not.toHaveBeenCalled()
    expect(hide).not.toHaveBeenCalled()
    expect(resume).not.toHaveBeenCalled()
    expect(show).not.toHaveBeenCalled()

    nativeState.change('inactive')
    nativeState.change('background')
    nativeState.change('inactive')
    expect(stopDiscovery).toHaveBeenCalledOnce()
    expect(hide).toHaveBeenCalledOnce()
    expect(resume).not.toHaveBeenCalled()
    expect(show).not.toHaveBeenCalled()
    nativeState.change('active')
    expect(resume).toHaveBeenCalledOnce()
    expect(show).toHaveBeenCalledOnce()
  } finally {
    root.componentWillUnmount()
    screen.componentWillUnmount()
  }
})

it('merges the native foreground and child window lifecycle, preserving the original caller', () => {
  let notify!: (entry?: object) => void
  const release = vi.fn()
  const origin = {
    path: 'pages/home', query: { id: '7' }, scene: 1037, apiCategory: 'embedded',
    referrerInfo: { appId: 'source', extraData: { note: 'hello' } }
  }
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', {
    getLaunchOptionsSync: () => origin,
    subscribeMiniProgramVisibility (listener: typeof notify) {
      notify = listener
      return release
    }
  })
  const Entry = createReactNativeApp(() => null, { appConfig: {}, pageList: [{ pagePath: '/pages/home' }] } as any, null)
  const instance = new Entry({})
  const show = vi.fn(), hide = vi.fn()
  onAppShow(show)
  onAppHide(hide)
  instance.componentDidMount()
  expect(show.mock.calls[0][0]).toMatchObject(origin)
  origin.referrerInfo.extraData.note = 'changed'
  getLaunchOptionsSync().referrerInfo.extraData.note = 'local'
  expect(getLaunchOptionsSync().referrerInfo.extraData.note).toBe('hello')
  notify()
  nativeState.change('inactive')
  nativeState.change('background')
  expect(hide).toHaveBeenCalledOnce()
  const entry = { scene: 1038, apiCategory: 'embedded', referrerInfo: { appId: 'child', extraData: { ok: true } } }
  notify(entry)
  expect(show).toHaveBeenCalledOnce()
  nativeState.change('active')
  nativeState.change('active')
  expect(show).toHaveBeenCalledTimes(2)
  expect(getEnterOptionsSync()).toMatchObject(entry)
  expect(getLaunchOptionsSync().scene).toBe(1037)
  instance.componentWillUnmount()
  expect(release).toHaveBeenCalledOnce()
})

it('keeps cold launch separate from re-entry and removes app event subscriptions on exit', () => {
  const Entry = createReactNativeApp(() => null, { appConfig: {}, pageList: [{ pagePath: '/pages/home' }] } as any, null)
  const instance = new Entry({ initPath: 'pages/home', initParams: { id: 1 } })
  const show = vi.fn(), hide = vi.fn(), missing = vi.fn()
  onAppShow(show)
  onAppHide(hide)
  onPageNotFound(missing)
  instance.componentDidMount()
  expect(show).toHaveBeenCalledTimes(1)
  const app = Current.app as any
  app.onHide()
  app.onShow({ path: 'pages/other', query: { id: 2 } })
  expect(hide).toHaveBeenCalledOnce()
  expect(show).toHaveBeenCalledTimes(2)
  expect(getLaunchOptionsSync().path).toBe('pages/home')
  getEnterOptionsSync().query.id = 77
  expect(getEnterOptionsSync()).toMatchObject({ path: 'pages/other', query: { id: 2 } })
  app.onPageNotFound({ path: 'missing' })
  expect(missing).toHaveBeenCalledWith({ path: 'missing', query: {}, isEntryPage: false })
  offAppShow(show)
  app.onShow({ path: 'ignored' })
  expect(show).toHaveBeenCalledTimes(2)
  instance.componentWillUnmount()
  app.onHide()
  expect(hide).toHaveBeenCalledOnce()
})

function makePage (key: string) {
  const Screen = createPageConfig(() => null, { pagePath: '/pages/repeated' })
  const page = new Screen({ route: { key } })
  page.pageScrollView.current = { scrollTo: vi.fn() }
  page.setState = (patch: any) => {
    page.state = { ...page.state, ...(typeof patch === 'function' ? patch(page.state) : patch) }
  }
  return page
}

it('scopes ads by mounted page, retaining the page id across focus changes on the same path', () => {
  const setMiniProgramAdPage = vi.fn()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { setMiniProgramAdPage })
  const first = makePage('first')
  first.componentDidMount()
  first.onBlurChange()
  const second = makePage('second')
  second.componentDidMount()
  expect(first.pageId).not.toBe(second.pageId)
  second.componentWillUnmount()
  first.onFocusChange()
  first.componentWillUnmount()
  expect(setMiniProgramAdPage.mock.calls).toEqual([
    [first.pageId, 'focus'], [first.pageId, 'focus'], [first.pageId, 'blur'],
    [second.pageId, 'focus'], [second.pageId, 'focus'], [second.pageId, 'unload'],
    [first.pageId, 'focus'], [first.pageId, 'unload']
  ])
})

it('closes only the current page container before dispatching a normal stack pop', async () => {
  const first = makePage('first'), second = makePage('second')
  try {
    const success = vi.fn(), complete = vi.fn()
    second.queryScope.layers.back.mockReturnValueOnce(true)
    await expect(navigateBack({ success, complete })).resolves.toEqual({ errMsg: 'navigateBack:ok' })
    expect(success).toHaveBeenCalledExactlyOnceWith({ errMsg: 'navigateBack:ok' })
    expect(complete).toHaveBeenCalledExactlyOnceWith({ errMsg: 'navigateBack:ok' })
    expect(pop).not.toHaveBeenCalled()
    expect(first.queryScope.layers.back).not.toHaveBeenCalled()
    await expect(navigateBack({ delta: 2 })).resolves.toEqual({ errMsg: 'stack' })
    expect(pop).toHaveBeenLastCalledWith({ delta: 2 })
    await navigateBack({ delta: -1 })
    expect(pop).toHaveBeenLastCalledWith({ delta: -1 })
    expect(second.queryScope.layers.back).toHaveBeenCalledTimes(2)
  } finally {
    second.componentWillUnmount()
    first.componentWillUnmount()
  }
})

it('targets the focused page instance even when the route appears twice', async () => {
  const first = makePage('first'), second = makePage('second')
  try {
    const onPullDownRefresh = vi.fn()
    injectPageInstance({ onPullDownRefresh } as any, second.pageId)
    await startPullDownRefresh()
    await startPullDownRefresh()
    expect(onPullDownRefresh).toHaveBeenCalledOnce()
    expect(first.state.refreshing).toBe(false)
    expect(second.state.refreshing).toBe(true)
    await stopPullDownRefresh()
    expect(second.state.refreshing).toBe(false)
    await expect(setBackgroundColor({ backgroundColor: '#abc' })).resolves.toEqual({ errMsg: 'setBackgroundColor:ok' })
    await expect(setBackgroundTextStyle({ textStyle: 'light' })).resolves.toEqual({ errMsg: 'setBackgroundTextStyle:ok' })
    expect(first.state.meta).toEqual({})
    expect(second.state.meta).toMatchObject({ backgroundColor: '#abc', backgroundTextStyle: 'light' })
    const scroll = vi.fn()
    const unsubscribe = second.meta.listen(scroll)
    second.onPageScroll({ nativeEvent: { contentOffset: { x: 0, y: 30 } } })
    expect(scroll).toHaveBeenCalledWith('scroll', { scrollTop: 30 })
    unsubscribe()
    await pageScrollTo({ selector: '#target', offsetTop: -8, duration: 0 })
    expect(second.pageScrollView.current.scrollTo).toHaveBeenCalledWith({ x: 0, y: 154, animated: false })
    expect(first.pageScrollView.current.scrollTo).not.toHaveBeenCalled()
    const late = pageScrollTo({ selector: '#target', duration: 0 })
    first.onFocusChange()
    await expect(late).rejects.toMatchObject({ errMsg: 'pageScrollTo:fail target not found' })
    expect(second.pageScrollView.current.scrollTo).toHaveBeenCalledTimes(1)
  } finally {
    second.componentWillUnmount()
    first.componentWillUnmount()
  }
})

it('reports page errors once to callbacks and promises, without mutating unrelated state', async () => {
  const page = makePage('bad')
  const fail = vi.fn(), success = vi.fn(), complete = vi.fn()
  const error = { errMsg: 'setBackgroundColor:fail invalid backgroundColor' }
  await expect(setBackgroundColor({ backgroundColor: 'invalid', fail, success, complete })).rejects.toEqual(error)
  expect(page.state.meta).toEqual({})
  expect(fail).toHaveBeenCalledWith(error)
  expect(complete).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledWith(error)
  expect(success).not.toHaveBeenCalled()
  page.componentWillUnmount()
  await expect(pageScrollTo()).rejects.toEqual({ errMsg: 'pageScrollTo:fail no active page' })
})

it('finishes timed page scroll once, cancelling any earlier motion on replacement or unload', () => {
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 16))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
  const page = makePage('animate')
  const done = vi.fn(), stale = vi.fn()
  try {
    page.meta.scroll(200, 200, stale)
    vi.advanceTimersByTime(32)
    page.meta.scroll(100, 64, done)
    vi.advanceTimersByTime(64)
    expect(page.pageScrollView.current.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 100, animated: false })
    expect(done).toHaveBeenCalledOnce()
    page.meta.scroll(20, 30, stale)
    page.componentWillUnmount()
    vi.runAllTimers()
    expect(stale).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})

it('routes a share to the active instance and resolves updated hook callbacks or class methods at tap time', () => {
  const setMiniProgramSharePage = vi.fn()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { setMiniProgramSharePage })
  const first = makePage('same-key')
  first.componentDidMount()
  const [id, action, descriptor] = setMiniProgramSharePage.mock.calls.at(-1)!
  expect([id, action, descriptor.route]).toEqual([first.pageId, 'focus', 'pages/repeated'])
  expect(descriptor.hasTimeline()).toBe(false)
  const message = vi.fn(({from}) => ({ title: from }))
  injectPageInstance({ onShareAppMessage: [message], onShareTimeline: [() => ({query: 'id=1'})] } as any, first.pageId)
  expect(descriptor.message({from: 'menu'})).toEqual({title: 'menu'})
  expect(descriptor.hasTimeline()).toBe(true)
  expect(descriptor.timeline()).toEqual({query: 'id=1'})
  first.screenRef.current = { onShareAppMessage (e) { return { title: e.target.id } } }
  expect(descriptor.message({from: 'button', target: {id: 'share'}})).toEqual({title: 'share'})
  expect(message).toHaveBeenCalledOnce()
  first.onBlurChange()
  expect(setMiniProgramSharePage).toHaveBeenLastCalledWith(id, 'blur')
  first.componentWillUnmount()
  expect(setMiniProgramSharePage).toHaveBeenLastCalledWith(id, 'unload')
})

it('binds live playback to the owner page across focus changes, including an explicit page argument', () => {
  const first = makePage('live-one')
  first.componentDidMount()
  const owner = Current.page!
  const locate = getLivePlayerLocator('stream')
  first.onBlurChange()
  const second = makePage('live-two')
  second.componentDidMount()
  expect(first.queryScope.players.visible).toHaveBeenLastCalledWith(false)
  expect(locate()).toEqual({ id: 'stream', page: first.queryScope })
  expect(getLivePlayerLocator('stream')()).toEqual({ id: 'stream', page: second.queryScope })
  expect(getLivePlayerLocator('stream', owner)()).toEqual(locate())
  second.componentWillUnmount()
  first.onFocusChange()
  expect(first.queryScope.players.visible).toHaveBeenLastCalledWith(true)
  first.componentWillUnmount()
})

it('keeps the live publisher locator attached to its originating page', () => {
  const first = makePage('push-1')
  first.componentDidMount()
  const lookup = getLivePusherLocator()
  first.onBlurChange()
  const second = makePage('push-2')
  second.componentDidMount()
  expect(getLivePusherLocator()()).toBe(second.queryScope)
  expect(lookup()).toBe(first.queryScope)
  second.componentWillUnmount()
  first.componentWillUnmount()
})

it('captures the visible page on background and shutdown, keeping exit data out of the launch query', () => {
  const config = { pagePath: '/pages/order', restartStrategy: 'homePageAndLatestPage' as const }
  const Screen = createPageConfig(() => null, config)
  const pageList = [{ ...config, component: Screen }]
  const port = { take: vi.fn(), save: vi.fn(), onClose: vi.fn() }
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { miniProgramExitState: port })
  const Entry = createReactNativeApp(() => null, { appConfig: {}, pageList } as any, null)
  const root = new Entry({ initPath: 'pages/order' })
  const first = new Screen({ route: { key: 'first', params: { id: '42' } } })
  const end = Date.now() + 9000
  let step = 1
  const callback = vi.fn(() => ({ data: { step }, expireTimeStamp: end }))
  injectPageInstance({ onSaveExitState: [callback] } as any, first.pageId)
  first.componentDidMount()
  root.componentDidMount()
  first.onBlurChange()
  first.onFocusChange()
  expect(callback).not.toHaveBeenCalled()
  nativeState.change('inactive')
  expect(callback).not.toHaveBeenCalled()
  nativeState.change('background')
  expect(callback).toHaveBeenCalledTimes(1)
  expect(port.save).toHaveBeenCalledWith({ path: 'pages/order', query: { id: '42' }, data: { step: 1 }, expireTimeStamp: end })
  nativeState.change('active')
  step = 2
  root.componentWillUnmount()
  first.componentWillUnmount()
  const saved = port.save.mock.calls.at(-1)![0]
  expect(saved.data).toEqual({ step: 2 })
  port.take.mockReturnValueOnce(saved)
  const next = new Entry({})
  expect(next.routerConfig.restoreLatest).toBe(true)
  expect(getLaunchOptionsSync()).toEqual({ path: 'pages/order', query: { id: '42' } })
  const page = new Screen({ route: { key: 'second', params: saved.query } })
  const load = vi.fn(() => Current.page?.exitState)
  injectPageInstance({ onLoad: [load] } as any, page.pageId)
  page.componentDidMount()
  expect(load).toHaveReturnedWith({ step: 2 })
  expect(Current.page?.exitState).toEqual({ step: 2 })
  page.componentWillUnmount()
  const fresh = new Screen({ route: { key: 'again' } })
  expect(Current.page?.exitState).toBeUndefined()
  next.componentWillUnmount()
  fresh.componentWillUnmount()
})

it('rejects stale routes, explicit launches, referrers, tab pages and expired exit state', () => {
  const page = { pagePath: '/pages/order', component: { restartStrategy: 'homePageAndLatestPage' } }
  const saved = { path: 'pages/order', query: { id: '42' }, data: { step: 3 }, expireTimeStamp: Date.now() + 10000 }
  const tried = [
    { props: { initPath: '/pages/order' } }, { props: { initParams: { id: '1' } } },
    { launchOptions: { scene: 1037, referrerInfo: { appId: 'other' } } },
    { override: { path: 'pages/missing' } }, { override: { expireTimeStamp: Date.now() } },
    { appConfig: { tabBar: { list: [{ pagePath: 'pages/order' }] } } },
    { component: { restartStrategy: 'homePage' } }
  ]
  for (const item of tried) {
    const take = vi.fn(() => ({ ...saved, ...item.override }))
    vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', {
      launchOptions: item.launchOptions, miniProgramExitState: { take, save: vi.fn(), onClose: vi.fn() }
    })
    const appConfig = item.appConfig ?? {}
    const pageList = [{ ...page, component: item.component || page.component }]
    const Entry = createReactNativeApp(() => null, { appConfig, pageList } as any, null)
    const root = new Entry(item.props ?? {})
    expect(root.routerConfig.restoreLatest).toBeUndefined()
    root.componentWillUnmount()
  }
})
