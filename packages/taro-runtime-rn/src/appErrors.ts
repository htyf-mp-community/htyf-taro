// This factory is also loaded by the native SDK before the app bundle runs.
// Keep it free of React imports and never attach a process-wide error handler.
type Rejection = { reason: unknown, promise: Promise<unknown> }
type LazyFailure = {
  type: 'subpackage'
  subpackage: string[]
  errMsg: 'loadSubpackage: timeout' | 'loadSubpackage: fail'
}
type ScriptError = Error & { stack: string }
type Listener<T> = (event: T) => unknown

function channel<T> () {
  const listeners = new Set<Listener<T>>()
  // App lifecycle callbacks are independent of wx.offError() and its counterparts.
  const lifecycle = new Set<Listener<T>>()
  function on (listener: Listener<T>) {
    if (typeof listener !== 'function') throw new TypeError('callback must be a function')
    listeners.add(listener)
  }
  function off (listener?: Listener<T>) {
    if (listener === undefined) listeners.clear()
    else listeners.delete(listener)
  }
  function subscribe (listener: Listener<T>) {
    lifecycle.add(listener)
    return () => { lifecycle.delete(listener) }
  }
  function emit (event: T) {
    const callbacks = [...lifecycle, ...listeners]
    for (const fn of callbacks) {
      try {
        const result = fn(event)
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
          void Promise.resolve(result).catch(listenerFailure)
        }
      } catch (error) { listenerFailure(error) }
    }
    return callbacks.length > 0
  }
  return { on, off, subscribe, emit, clear () { listeners.clear(); lifecycle.clear() } }
}

function listenerFailure (cause: unknown) {
  console.error('Mini-program error listener failed', cause)
}

function scriptError (cause: unknown): ScriptError {
  try {
    const error = cause as Error
    if (typeof error?.stack === 'string' && typeof error.message === 'string') return error as ScriptError
    const message = String(error?.message ?? cause)
    return Object.assign(new Error(message), { stack: String(error?.stack || message) })
  } catch { return Object.assign(new Error('Unknown mini-program error'), { stack: 'Unknown mini-program error' }) }
}

export function createAppErrors () {
  const errors = channel<ScriptError>()
  const rejections = channel<Rejection>()
  const seen = new WeakSet<object>()
  const managed = new WeakSet<object>()
  let active = true
  let dispatching = false
  const lazyListeners = new Set<Listener<LazyFailure>>()
  const pending = new Set<ReturnType<typeof setTimeout>>()
  let lazyTimeout = 5000
  function onLazyLoadError (listener: Listener<LazyFailure>, timeout?: number) {
    if (!active) return
    if (typeof listener !== 'function') throw new TypeError('callback must be a function')
    if (timeout !== undefined) {
      if (!Number.isInteger(timeout) || timeout < 0 || timeout > 0x7fffffff) throw new RangeError('invalid timeout')
      lazyTimeout = timeout
    }
    lazyListeners.add(listener)
  }
  function offLazyLoadError (listener?: Listener<LazyFailure>) {
    if (listener === undefined) lazyListeners.clear()
    else lazyListeners.delete(listener)
  }
  function notifyLazy (root: string, errMsg: LazyFailure['errMsg']) {
    for (const fn of [...lazyListeners]) {
      if (!active || !lazyListeners.has(fn)) continue
      try {
        const result = fn({ type: 'subpackage', subpackage: [root], errMsg })
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
          void Promise.resolve(result).catch(listenerFailure)
        }
      } catch (error) { listenerFailure(error) }
    }
  }
  // Timeout is a progress notification. A later success can still replace the
  // placeholder, and a confirmed failure generates a separate notification.
  function trackSubpackage (root: string, load: Promise<unknown>) {
    if (!root || !active) return
    const timer = setTimeout(() => {
      if (pending.has(timer)) notifyLazy(root, 'loadSubpackage: timeout')
    }, lazyTimeout)
    pending.add(timer)
    function finish () {
      if (!pending.delete(timer)) return false
      clearTimeout(timer)
      return true
    }
    void load.then(finish, () => {
      if (finish()) notifyLazy(root, 'loadSubpackage: fail')
    })
  }
  function reportError (cause: unknown) {
    if (!active || dispatching) return false
    dispatching = true
    try { return errors.emit(scriptError(cause)) } finally { dispatching = false }
  }
  function reportRejection (reason: unknown, promise: Promise<unknown>) {
    if (!active || dispatching || seen.has(promise)) return false
    seen.add(promise)
    dispatching = true
    try { return rejections.emit({ reason, promise }) } finally { dispatching = false }
  }
  // A lifecycle or timer callback's return value has no consumer.
  function observe (result: unknown) {
    if (!active || !result || typeof (result as Promise<unknown>).then !== 'function') return
    const promise = result as Promise<unknown>
    if (managed.has(promise)) return
    void promise.then(undefined, reason => {
      if (!active || seen.has(promise)) return
      if (!reportRejection(reason, promise)) console.warn('Unhandled mini-program rejection', reason)
    })
  }
  function invoke (fn: Function, receiver: unknown, args: unknown[]) {
    try {
      const result = fn.apply(receiver, args)
      observe(result)
      return result
    } catch (error) {
      if (!reportError(error)) throw error
    }
  }
  function clear () {
    errors.clear()
    rejections.clear()
    lazyListeners.clear()
    lazyTimeout = 5000
    for (const timer of pending) clearTimeout(timer)
    pending.clear()
  }
  return {
    api: {
      onLazyLoadError, offLazyLoadError,
      onError: errors.on, offError: errors.off,
      onUnhandledRejection: rejections.on, offUnhandledRejection: rejections.off
    },
    subscribeError: (fn: Listener<string>) => errors.subscribe(error => fn(error.stack || error.message)),
    subscribeRejection: rejections.subscribe,
    markScoped (promise: Promise<unknown>) { managed.add(promise) },
    reportError, reportRejection, observe, invoke, trackSubpackage, clear,
    dispose () { active = false; clear() }
  }
}

type AppErrors = ReturnType<typeof createAppErrors>
let local: AppErrors | undefined
export function appErrors (): AppErrors {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramErrors?: AppErrors } }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  return client?.miniProgramErrors ?? (local ??= createAppErrors())
}

export const onLazyLoadError = (fn: Listener<LazyFailure>, timeout?: number) => appErrors().api.onLazyLoadError(fn, timeout)
export const offLazyLoadError = (fn?: Listener<LazyFailure>) => appErrors().api.offLazyLoadError(fn)
export const onError = (fn: Listener<ScriptError>) => appErrors().api.onError(fn)
export const offError = (fn?: Listener<ScriptError>) => appErrors().api.offError(fn)
export const onUnhandledRejection = (fn: Listener<Rejection>) => appErrors().api.onUnhandledRejection(fn)
export const offUnhandledRejection = (fn?: Listener<Rejection>) => appErrors().api.offUnhandledRejection(fn)

export function runLifecycle (fn: Function, receiver: unknown, args: unknown[]) {
  return appErrors().invoke(fn, receiver, args)
}
