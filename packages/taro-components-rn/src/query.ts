import { PagePlayers } from './mediaWindows'
import { FontRegistry } from './resources'
import type { CameraHandle } from './components/Camera'
import { CanvasNode } from './components/Canvas/surface'
import { SnapshotNode } from './components/Snapshot/capture'
import { PageLayers } from './components/ShareElement/registry'
import { ScriptPage } from './components/Script/page'
import type { VideoHandle } from './components/Video'
import type MapView from 'react-native-maps'
import * as React from 'react'
import { Dimensions, StyleSheet } from 'react-native'

interface HostView {
  measureInWindow?(callback: (x: number, y: number, width: number, height: number) => void): void
  contains?(other: HostView): boolean
}
type Scroll = { scrollTop: number, scrollLeft: number, scrollWidth?: number, scrollHeight?: number }
type Target = { node: HostView, publicNode?: object, publicContext?: object, props: Record<string, any>, scroll?: () => Scroll }
type Rect = { left: number, top: number, right: number, bottom: number, width: number, height: number }
type Fields = { id?: boolean, dataset?: boolean, rect?: boolean, size?: boolean, scrollOffset?: boolean,
  node?: boolean, context?: boolean, properties?: string[], computedStyle?: string[] }
type Callback = (data: any) => void
const emptyScroll = { scrollTop: 0, scrollLeft: 0 }

export type MediaDescriptor = Partial<{ width: number, minWidth: number, maxWidth: number, height: number,
  minHeight: number, maxHeight: number, orientation: 'landscape' | 'portrait' }>

export function matchesMedia (d: MediaDescriptor, width: number, height: number) {
  return (d.width == null || width === d.width) && (d.height == null || height === d.height) &&
    width >= (d.minWidth ?? 0) && height >= (d.minHeight ?? 0) &&
    width <= (d.maxWidth ?? Infinity) && height <= (d.maxHeight ?? Infinity) &&
    (!d.orientation || d.orientation === (width > height ? 'landscape' : 'portrait'))
}

export function datasetOf (props: object) {
  const entries = Object.entries(props).filter(([key]) => key.startsWith('data-'))
  return Object.fromEntries(entries.map(([key, value]) =>
    [key.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]))
}

export function measure (node: HostView): Promise<Rect | null> {
  if (!node?.measureInWindow) return Promise.resolve(null)
  return new Promise(resolve => {
    // Fabric can drop the callback when a route unmounts between exec and measurement.
    const timer = setTimeout(() => resolve(null), 500)
    try {
      node.measureInWindow!((left, top, width, height) => {
        clearTimeout(timer)
        if (![left, top, width, height].every(Number.isFinite)) return resolve(null)
        resolve({ left, top, width, height, right: left + width, bottom: top + height })
      })
    } catch { clearTimeout(timer); resolve(null) }
  })
}

function matches (target: Target, selector: string) {
  if (selector === '*') return true
  const parts = selector.match(/[.#][\w\u0080-\uffff-]+/g)
  if (!parts || parts.join('') !== selector) return false
  const classes = String(target.props.className ?? '').split(/\s+/)
  return parts.every(part => part[0] === '#' ? target.props.id === part.slice(1) : classes.includes(part.slice(1)))
}

function viewport (): Rect {
  const { width, height } = Dimensions.get('window')
  return { left: 0, top: 0, width, height, right: width, bottom: height }
}

export interface AudioController {
  play(): void
  pause(): void
  seek(position: number): void
  setSrc(src: string): void
}

export class QueryScope {
  private scriptPage?: ScriptPage
  scripts () {
    return this.scriptPage ??= new ScriptPage((name, args) => this.invokePageMethod(name, args))
  }
  routeKey?: string
  private webviews = new Set<{ url: string }>()
  registerWebview (entry: { url: string }) {
    this.webviews.add(entry)
    return () => { this.webviews.delete(entry) }
  }
  webviewUrl () {
    let url = ''
    for (const entry of this.webviews) url = entry.url
    return url
  }
  nativeComponents?: Map<string, () => any>
  asyncComponents?: Map<string, {
    source: { current?: unknown, start(): Promise<unknown> }
    placeholder: string
  }>
  readonly layers = new PageLayers()
  readonly fonts = new FontRegistry()
  private pageMethods?: () => (object | undefined | null)[]

  bindPageMethods (resolve: () => (object | undefined | null)[]) {
    this.pageMethods = resolve
  }

  invokePageMethod (name: string, ...args: unknown[]) {
    if (!/^[a-zA-Z_$][\w$]*$/.test(name) || name === 'constructor' || name in Object.prototype) return
    for (const instance of this.pageMethods?.() ?? []) {
      if (!instance) continue
      const fn = (instance as Record<string, unknown>)[name]
      if (typeof fn === 'function') return fn.apply(instance, args)
    }
  }

  private focused?: { owner: object, start: number, end: number }

  focusInput (owner: object, range: { start: number, end: number }) {
    this.focused = { owner, start: range.start, end: range.end }
  }

  selectInput (owner: object, range: { start: number, end: number }) {
    if (this.focused?.owner === owner) this.focusInput(owner, range)
  }

  blurInput (owner: object) {
    if (this.focused?.owner === owner) this.focused = undefined
  }

  selectedTextRange () {
    if (!this.focused) throw new Error('no focused input')
    const { start, end } = this.focused
    return { start, end }
  }

  private cameras = new Map<string, CameraHandle>()
  private labelTargets = new Map<string, () => void>()

  registerLabelTarget (id: string, press: () => void) {
    this.labelTargets.set(id, press)
    return () => { if (this.labelTargets.get(id) === press) this.labelTargets.delete(id) }
  }

  pressLabelTarget (id: string) {
    this.labelTargets.get(id)?.()
  }
  readonly players = new PagePlayers()
  private videos = new Map<string, VideoHandle>()

  registerCamera (id: string, view: CameraHandle) {
    this.cameras.set(id, view)
    return () => { if (this.cameras.get(id) === view) this.cameras.delete(id) }
  }

  registerVideo (id: string, view: VideoHandle) {
    this.videos.set(id, view)
    return () => { if (this.videos.get(id) === view) this.videos.delete(id) }
  }

  cameraLocator (id?: string) {
    return () => {
      const view = id ? this.cameras.get(id) : this.cameras.values().next().value
      if (!view) throw new Error('camera component not found')
      return view
    }
  }

  videoLocator (id: string) {
    return () => {
      const view = this.videos.get(id)
      if (!view) throw new Error('video component not found')
      return view
    }
  }

  private maps = new Map<string, { map: MapView, command?: (name: string, options: unknown) => void | Promise<void> }>()

  registerMap (id: string, map: MapView, command?: (name: string, options: unknown) => void | Promise<void>) {
    const entry = { map, command }
    this.maps.set(id, entry)
    return () => { if (this.maps.get(id) === entry) this.maps.delete(id) }
  }

  mapLocator (id: string) {
    const resolve = () => {
      const entry = this.maps.get(id)
      if (!entry) throw new Error('map component not found')
      return entry
    }
    return Object.assign(() => resolve().map, {
      command (name: string, options: unknown) {
        const { command } = resolve()
        if (!command) throw Error('map controls unavailable')
        return command(name, options)
      }
    })
  }

  private audio = new Map<string, AudioController>()

  registerAudio (id: string, controller: AudioController) {
    this.audio.set(id, controller)
    return () => { if (this.audio.get(id) === controller) this.audio.delete(id) }
  }

  audioContext (id: string): AudioController {
    const controller = () => {
      const player = this.audio.get(id)
      if (!player) throw new Error('createAudioContext:fail audio component not found')
      return player
    }
    return {
      play: () => controller().play(), pause: () => controller().pause(),
      setSrc: src => controller().setSrc(src), seek: position => controller().seek(position)
    }
  }

  private nodes = new Set<Target>()
  canvas (id: string, component?: { current?: HostView } & HostView): CanvasNode {
    const parent = component?.current ?? component
    for (const { props, node, publicNode } of this.nodes) {
      if (id && publicNode instanceof CanvasNode && (props.canvasId || props.id) === id &&
          (!parent?.contains || parent.contains(node))) return publicNode
    }
    throw new Error('canvas component not found')
  }
  private observers = new Set<() => void>()
  scroll: Scroll = emptyScroll

  register (target: Target) {
    this.nodes.add(target)
    this.changed()
    return () => { this.nodes.delete(target); this.changed() }
  }

  changed () { this.observers.forEach(notify => notify()) }

  find (selector: string, parent?: HostView) {
    const selectors = selector.split(',').map(value => value.trim())
    return [...this.nodes].filter(target => selectors.some(selector => matches(target, selector)) &&
      (!parent?.contains || parent.contains(target.node)))
  }

  private teardown = new Set<() => void>()

  dispose () {
    this.scriptPage?.dispose()
    this.scriptPage = undefined
    this.routeKey = undefined
    this.webviews.clear()
    this.nativeComponents = undefined
    this.asyncComponents = undefined
    this.layers.clear()
    this.fonts.dispose()
    this.pageMethods = undefined
    this.teardown.forEach(disconnect => disconnect())
    this.focused = undefined
    this.cameras.clear()
    this.labelTargets.clear()
    this.players.dispose()
    this.videos.clear()
    this.maps.clear()
    this.audio.clear()
    this.nodes.forEach(({ publicNode }) => {
      if (publicNode instanceof CanvasNode || publicNode instanceof SnapshotNode) publicNode.release()
    })
    this.nodes.clear()
    this.observers.clear()
  }

  mediaObserver () {
    let release: (() => void) | undefined
    const disconnect = () => {
      release?.()
      release = undefined
      this.teardown.delete(disconnect)
    }
    const observe = (d: MediaDescriptor, callback: Callback) => {
      disconnect()
      let last: boolean | undefined
      const update = () => {
        const { width, height } = viewport()
        const matches = matchesMedia(d, width, height)
        if (matches !== last) { last = matches; callback({ matches }) }
      }
      const subscription = Dimensions.addEventListener('change', update)
      release = () => subscription.remove()
      this.teardown.add(disconnect)
      update()
    }
    return { observe, disconnect }
  }

  intersectionObserver (
    parent?: HostView, options: { thresholds?: number[], initialRatio?: number, observeAll?: boolean } = {}
  ) {
    type Margins = Partial<Pick<Rect, 'left' | 'right' | 'top' | 'bottom'>>
    let relative: string | undefined
    let margins: Margins = {}
    let release: (() => void) | undefined
    const disconnect = () => {
      release?.()
      release = undefined
      this.teardown.delete(disconnect)
    }
    const observe = (selector: string, callback: Callback) => {
      disconnect()
      const previous = new WeakMap<Target, number>()
      const thresholds = options.thresholds?.length ? options.thresholds : [0]
      let timer: ReturnType<typeof setTimeout> | undefined
      let pending = false
      let dirty = false
      let live = true
      const check = async () => {
        const base = relative ? await measure(this.find(relative, parent)[0]?.node) : viewport()
        if (!live || !base) return
        const left = base.left - (margins.left ?? 0)
        const top = base.top - (margins.top ?? 0)
        const right = base.right + (margins.right ?? 0)
        const bottom = base.bottom + (margins.bottom ?? 0)
        const relativeRect = { left, top, right, bottom, width: right - left, height: bottom - top }
        const targets = this.find(selector, parent)
        await Promise.all((options.observeAll ? targets : targets.slice(0, 1)).map(async target => {
          const rect = await measure(target.node)
          if (!live || !rect || !this.nodes.has(target)) return
          const x = Math.max(left, rect.left)
          const y = Math.max(top, rect.top)
          const width = Math.max(0, Math.min(right, rect.right) - x)
          const height = Math.max(0, Math.min(bottom, rect.bottom) - y)
          const area = rect.width * rect.height
          const ratio = area > 0 ? (width * height) / area : 0
          const last = previous.get(target) ?? options.initialRatio ?? 0
          previous.set(target, ratio)
          const crossed = thresholds.some(t => t === 0 ? (last > 0) !== (ratio > 0) : (last >= t) !== (ratio >= t))
          if (crossed) callback({
            id: target.props.id, dataset: datasetOf(target.props), time: Date.now(),
            boundingClientRect: rect, relativeRect, intersectionRatio: ratio,
            intersectionRect: { left: x, top: y, right: x + width, bottom: y + height, width, height }
          })
        }))
      }
      const update = () => {
        if (!live || timer !== undefined) return
        if (pending) { dirty = true; return }
        timer = setTimeout(() => {
          timer = undefined
          pending = true
          void check().catch(error => console.error('IntersectionObserver', error)).finally(() => {
            pending = false
            if (dirty) { dirty = false; update() }
          })
        }, 0)
      }
      const resize = Dimensions.addEventListener('change', update)
      this.observers.add(update)
      this.teardown.add(disconnect)
      release = () => {
        live = false
        clearTimeout(timer)
        resize.remove()
        this.observers.delete(update)
      }
      update()
    }
    const observer = {
      observe, disconnect,
      relativeTo (selector: string, offset: Margins = {}) { relative = selector; margins = offset; return observer },
      relativeToViewport (offset: Margins = {}) { relative = undefined; margins = offset; return observer }
    }
    return observer
  }

  query () {
    let parent: HostView | undefined
    const queue: Array<{ read: () => Promise<unknown>, callback?: Callback }> = []
    const select = (selector: string | undefined, all: boolean) => {
      const fields = (options: Fields, callback?: Callback) => {
        const scope = parent
        const read = async () => {
          const list = selector === undefined ? [undefined] : this.find(selector, scope)
          const results = await Promise.all((all ? list : list.slice(0, 1)).map(async target => {
            const props = target?.props ?? {}
            const data: Record<string, unknown> = {}
            if (options.id) data.id = props.id ?? ''
            if (options.dataset) data.dataset = datasetOf(props)
            if (options.node) data.node = target?.publicNode ?? target?.node
            if (options.context) data.context = target?.publicContext ?? target?.node
            if (options.scrollOffset) Object.assign(data, target ? target.scroll?.() ?? emptyScroll : this.scroll)
            for (const name of options.properties ?? []) data[name] = props[name]
            const style = StyleSheet.flatten(props.style) ?? {}
            for (const name of options.computedStyle ?? []) data[name] = style[name]
            if (options.rect || options.size) {
              const rect = target ? await measure(target.node) : viewport()
              if (!rect || (target && !this.nodes.has(target))) return null
              const { width, height, ...position } = rect
              if (options.size) Object.assign(data, { width, height })
              if (options.rect) Object.assign(data, position)
            }
            return data
          }))
          return all ? results.filter(Boolean) : results[0] ?? null
        }
        queue.push({ read, callback })
        return query
      }
      return {
        fields,
        boundingClientRect: (cb?: Callback) => fields({ id: true, dataset: true, rect: true, size: true }, cb),
        scrollOffset: (cb?: Callback) => fields({ id: true, dataset: true, scrollOffset: true }, cb),
        node: (cb?: Callback) => fields({ node: true }, cb),
        context: (cb?: Callback) => fields({ context: true }, cb)
      }
    }
    const query = {
      in (component: { current?: HostView } & HostView) { parent = component?.current ?? component; return query },
      select: (selector: string) => select(selector, false),
      selectAll: (selector: string) => select(selector, true),
      selectViewport: () => select(undefined, false),
      async exec (callback?: Callback) {
        const pending = queue.splice(0)
        const results = await Promise.all(pending.map(item => item.read()))
        pending.forEach((item, i) => item.callback?.(results[i]))
        callback?.(results)
        return results
      }
    }
    return query
  }
}

export const QueryContext = React.createContext<QueryScope | null>(null)

export function useQueryNode<T extends HostView> (props: object, forwarded?: React.ForwardedRef<T>, publicNode?: object, publicContext?: object) {
  const scope = React.useContext(QueryContext)
  const target = React.useRef<Target | null>(null)
  const current = React.useRef(props)
  React.useLayoutEffect(() => {
    current.current = props
    if (target.current) {
      target.current.props = props
      scope?.changed()
    }
  }, [scope, props])
  return React.useCallback((node: T | null) => {
    const cleanup: unknown = typeof forwarded === 'function' ? forwarded(node) : undefined
    if (forwarded && typeof forwarded !== 'function') forwarded.current = node
    if (!node) return
    const item = { node, props: current.current, publicNode, publicContext }
    target.current = item
    const release = scope?.register(item)
    return () => {
      release?.()
      target.current = null
      if (typeof cleanup === 'function') cleanup()
      else if (typeof forwarded === 'function') forwarded(null)
      else if (forwarded) forwarded.current = null
    }
  }, [scope, forwarded, publicNode, publicContext])
}
