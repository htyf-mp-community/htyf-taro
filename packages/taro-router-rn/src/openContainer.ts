export type OpenBox = { left: number, top: number, width: number, height: number }
export type OpenProps = {
  transitionType?: 'fade' | 'fadeThrough'
  transitionDuration?: number
  closedColor?: string
  closedElevation?: number
  closeBorderRadius?: number
  closedBorderRadius?: number
  middleColor?: string
  openColor?: string
  openElevation?: number
  openBorderRadius?: number
}

const dimension = (value: number | undefined, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : fallback

export function containerOptions (settings: OpenProps) {
  return {
    fadeThrough: settings.transitionType === 'fadeThrough',
    duration: dimension(settings.transitionDuration, 300),
    closedColor: settings.closedColor || 'white',
    closedElevation: dimension(settings.closedElevation),
    closedRadius: dimension(settings.closeBorderRadius ?? settings.closedBorderRadius),
    middleColor: settings.middleColor || settings.closedColor || 'white',
    openColor: settings.openColor || 'white',
    openElevation: dimension(settings.openElevation),
    openRadius: dimension(settings.openBorderRadius)
  }
}

export type OpenOptions = ReturnType<typeof containerOptions>
export type OpenSource = {
  routeKey?: string
  options: OpenOptions
  measure(): Promise<OpenBox | null>
  picture(box: OpenBox): Promise<string | undefined>
}

const token = Symbol('Taro OpenContainer')
const sources = new WeakMap<object, OpenSource>()
let tap: { source: OpenSource, taken: boolean } | undefined

// Only navigateTo called inside this tap can receive the transition. Do not
// retain a pending card for a later timer, failed URL, or unrelated click.
export function withOpenContainer<T> (source: OpenSource, callback: () => T): T {
  const previous = tap
  tap = { source, taken: false }
  try { return callback() } finally { tap = previous }
}

export function containerPush<T extends object> (action: T, currentKey?: string): T {
  if (!tap || !tap.source.options.duration) return action
  if (tap.taken || (tap.source.routeKey && tap.source.routeKey !== currentKey)) {
    throw new Error('container is no longer active')
  }
  tap.taken = true
  const id = {}
  sources.set(id, tap.source)
  return { ...action, [token]: id }
}

export function openSource (route: object): OpenSource | undefined {
  return sources.get(route?.[token])
}

// Route identity is assigned by StackRouter. Keep the opaque association on
// that route, outside params, without rewriting page URLs or the back stack.
export function containerRouter (original) {
  return {
    getStateForAction (state, action, options) {
      const next = original.getStateForAction(state, action, options)
      if (!next || action.type !== 'PUSH' || !openSource(action)) return next
      const routes = next.routes.slice()
      const destination = routes[next.index]
      if (!destination || state.routes.some(item => item.key === destination.key)) return next
      routes[next.index] = { ...destination, [token]: action[token] }
      return { ...next, routes }
    }
  }
}

export function singleReturn (action: { type: string, payload?: { count?: number } }) {
  return action.type === 'GO_BACK' || (action.type === 'POP' && (action.payload?.count ?? 1) === 1)
}

export function localBox (box: OpenBox, stage: OpenBox) {
  if (![box, stage].every(r => r && [r.left, r.top, r.width, r.height].every(Number.isFinite) &&
    r.width > 0 && r.height > 0)) return
  const left = box.left - stage.left, top = box.top - stage.top
  if (left >= stage.width || top >= stage.height || left + box.width <= 0 || top + box.height <= 0) return
  return { left, top, width: box.width, height: box.height }
}

const mix = (a: number, b: number, p: number) => a + (b - a) * p
export function containerFrame (source: OpenBox, stage: OpenBox, options: OpenOptions, progress: number) {
  const p = Math.min(1, Math.max(0, progress))
  const split = 0.35
  const width = mix(source.width, stage.width, p)
  const height = mix(source.height, stage.height, p)
  const through = options.fadeThrough
  return {
    left: source.left * (1 - p), top: source.top * (1 - p), width, height,
    radius: mix(options.closedRadius, options.openRadius, p),
    elevation: mix(options.closedElevation, options.openElevation, p),
    closed: through ? Math.max(0, 1 - p / split) : 1 - p,
    open: through ? Math.max(0, (p - split) / (1 - split)) : p,
    middle: through ? Math.min(p / split, (1 - p) / (1 - split)) : 0
  }
}
