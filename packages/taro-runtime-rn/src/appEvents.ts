import { runLifecycle } from './appErrors'

// A runtime is loaded once per mini-program sandbox. App events are separate
// from page hooks, which also fire when focusing a different page.
type Entry = {
  path: string
  query: Record<string, unknown>
  scene?: number
  apiCategory?: string
  shareTicket?: string
  referrerInfo?: Record<string, unknown>
}
type MissingPage = Pick<Entry, 'path' | 'query'> & { isEntryPage: boolean }

function channel<T> () {
  const listeners = new Set<(event: T) => void>()
  const on = (fn: (event: T) => void) => {
    if (typeof fn !== 'function') throw new TypeError('callback must be a function')
    listeners.add(fn)
  }
  const off = (fn?: (event: T) => void) => {
    if (fn) listeners.delete(fn)
    else listeners.clear()
  }
  const emit = (data: T) => {
    for (const fn of [...listeners]) {
      try { runLifecycle(fn, undefined, [data]) } catch (err) { console.error('App event handler failed', err) }
    }
  }
  return { on, off, emit }
}

const shown = channel<ReturnType<typeof getEnterOptionsSync>>()
const hidden = channel<ReturnType<typeof getEnterOptionsSync>>()
const missing = channel<MissingPage>()
let entry: Entry = { path: '', query: {} }

export const onAppShow = shown.on
export const offAppShow = shown.off
export const onAppHide = hidden.on
export const offAppHide = hidden.off
export const onPageNotFound = missing.on
export const offPageNotFound = missing.off

export function getEnterOptionsSync () {
  return {
    ...entry, scene: entry.scene ?? 0, shareTicket: entry.shareTicket ?? '',
    referrerInfo: copyReferrer(entry.referrerInfo), query: { ...entry.query }
  }
}

export function copyReferrer (info?: Record<string, unknown>) {
  return info?.extraData === undefined ? { ...info } : { ...info, extraData: JSON.parse(JSON.stringify(info.extraData)) }
}

export function setEntry (options: Entry) {
  entry = { ...options, query: { ...options.query }, referrerInfo: copyReferrer(options.referrerInfo) }
}

export function dispatchAppEvent (lifecycle: string, options?: Partial<Entry> & { isEntryPage?: boolean }) {
  if (lifecycle === 'componentDidShow') {
    if (options?.path) setEntry({ ...options, path: options.path, query: options.query ?? {} })
    shown.emit(getEnterOptionsSync())
  } else if (lifecycle === 'componentDidHide') {
    hidden.emit(getEnterOptionsSync())
  } else if (lifecycle === 'onPageNotFound') {
    missing.emit({ isEntryPage: !!options?.isEntryPage, path: options?.path ?? '', query: { ...options?.query } })
  }
}

export function releaseAppEvents () {
  offAppShow()
  offAppHide()
  offPageNotFound()
  setEntry({ path: '', query: {} })
}
