// The host imports this factory before React and the page runtime are available.
const types = ['navigation', 'render', 'script'] as const
type Kind = typeof types[number]
type Entry = {
  entryType: Kind
  name: 'appLaunch' | 'route' | 'firstRender' | 'evaluateScript'
  startTime: number
  duration: number
  path?: string
  navigationStart?: number
  navigationType?: string
  moduleName?: string
  fileList?: string[]
}
type Option = { type: Kind, entryTypes?: never } | { type?: never, entryTypes: Kind[] }
type Invoke = (fn: Function, receiver: unknown, args: unknown[]) => unknown

function copy (entry: Entry) {
  return entry.fileList ? { ...entry, fileList: [...entry.fileList] } : { ...entry }
}

function entryList (entries: Entry[]) {
  return {
    getEntries: () => entries.map(copy),
    getEntriesByType: (type: string) => entries.filter(e => e.entryType === type).map(copy),
    getEntriesByName: (name: string, type?: string) =>
      entries.filter(e => e.name === name && (type === undefined || e.entryType === type)).map(copy)
  }
}

type Observer = { supportedEntryTypes: Kind[], observe(option: Option): void, disconnect(): void }

export function createAppPerformance (started = Date.now(), invoke?: Invoke) {
  const buffer: Entry[] = []
  const observers = new Map<Observer, (entry: Entry) => void>()
  let capacity = 30
  let active = true
  let launched = false

  function trim () {
    if (buffer.length > capacity) buffer.splice(0, buffer.length - capacity)
  }

  function record (entry: Entry) {
    if (!active) return
    buffer.push(entry)
    trim()
    for (const enqueue of observers.values()) enqueue(entry)
  }

  function createObserver (callback: (list: ReturnType<typeof entryList>, observer: Observer) => void) {
    if (typeof callback !== 'function') throw new TypeError('Performance observer requires a callback')
    let queue: Entry[] = []
    const selected = new Set<Kind>()
    function enqueue (entry: Entry) {
      if (!selected.has(entry.entryType)) return
      queue.push(entry)
      if (queue.length > 1) return
      const batch = queue
      void Promise.resolve().then(() => {
        if (!active || batch !== queue) return
        queue = []
        const list = entryList(batch)
        if (invoke) invoke(callback, undefined, [list, observer])
        else return callback(list, observer)
      }).catch(error => console.error('Performance observer failed', error))
    }
    const observer: Observer = {
      get supportedEntryTypes () { return [...types] },
      observe (option) {
        if (!active) return
        if ((option?.type === undefined) === (option?.entryTypes === undefined)) {
          throw new TypeError('Specify either type or entryTypes')
        }
        const list = option.type === undefined ? option.entryTypes : [option.type]
        if (!Array.isArray(list) || !list.length || !list.every(type => types.includes(type))) {
          throw new TypeError('Unsupported performance entry type')
        }
        if (option.entryTypes) selected.clear()
        list.forEach(type => selected.add(type))
        observers.set(observer, enqueue)
      },
      disconnect () {
        observers.delete(observer)
        selected.clear()
        queue = []
      }
    }
    return observer
  }
  const api = {
    ...entryList(buffer),
    createObserver,
    setBufferSize (size: number) {
      if (!Number.isSafeInteger(size) || size < 0) throw new RangeError('Invalid performance buffer size')
      capacity = size
      trim()
    }
  }
  return {
    api,
    ready (path: string, created: number) {
      const now = Date.now()
      if (!launched) {
        launched = true
        record({ entryType: 'navigation', name: 'appLaunch', path, startTime: started,
          navigationStart: started, navigationType: 'appLaunch', duration: Math.max(0, now - started) })
      }
      record({ entryType: 'render', name: 'firstRender', path, startTime: created, duration: Math.max(0, now - created) })
    },
    route (navigationType: string, path: string, startTime: number) {
      record({ entryType: 'navigation', name: 'route', path, navigationType, navigationStart: startTime,
        startTime, duration: Math.max(0, Date.now() - startTime) })
    },
    script (file: string, startTime: number, endTime: number) {
      record({ entryType: 'script', name: 'evaluateScript', moduleName: 'APP', fileList: [file],
        startTime, duration: Math.max(0, endTime - startTime) })
    },
    dispose () {
      active = false
      for (const observer of observers.keys()) observer.disconnect()
      buffer.length = 0
    }
  }
}

type AppPerformance = ReturnType<typeof createAppPerformance>
let standalone: AppPerformance | undefined
export function appPerformance () {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramPerformance?: AppPerformance } }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  return client?.miniProgramPerformance ?? (standalone ??= createAppPerformance())
}

export function releaseStandalonePerformance (owner: AppPerformance) {
  if (standalone === owner) {
    standalone.dispose()
    standalone = undefined
  }
}

export const getPerformance = () => appPerformance().api
