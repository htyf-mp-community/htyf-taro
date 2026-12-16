import { invoke } from './result'

export function events<T> () {
  const listeners = new Set<(data: T) => void>()
  let active = true
  return {
    on (fn: (data: T) => void) {
      if (active && typeof fn === 'function') listeners.add(fn)
    },
    off (fn?: (data: T) => void) {
      if (fn) listeners.delete(fn)
      else listeners.clear()
    },
    emit (data: T) {
      listeners.forEach(fn => {
        try { fn(data) } catch (error) { console.error('Task listener error', error) }
      })
    },
    close () { active = false; listeners.clear() }
  }
}

export type Control = {
  stopped: () => boolean
  onAbort: (cancel: () => void | Promise<void>) => void
  headers: (header: Record<string, string>) => void
}

export function createTask<T extends object> (
  name: string, options: Parameters<typeof invoke<T>>[1] & { timeout?: number },
  run: (control: Control) => Promise<T>, cleanup: () => void
) {
  const headers = events<{ header: Record<string, string> }>()
  let stop: (reason: string) => void
  const task = invoke<T>(name, options, () => new Promise<T>((resolve, reject) => {
    let active = true
    let cancel: (() => void | Promise<void>) | undefined
    const timeout = options?.timeout ?? 60000
    const timer = setTimeout(() => stop('timeout'), timeout)
    function finish () {
      if (!active) return false
      active = false
      clearTimeout(timer)
      headers.close()
      cleanup()
      return true
    }
    stop = reason => {
      if (!finish()) return
      reject(new Error(reason))
      try { void Promise.resolve(cancel?.()).catch(() => {}) } catch { /* already settled */ }
    }
    const control: Control = {
      stopped: () => !active,
      onAbort: fn => { cancel = fn },
      headers: header => headers.emit({ header })
    }
    run(control).then(
      data => { if (finish()) resolve(data) },
      error => { if (finish()) reject(error) }
    )
  }))
  return Object.assign(task, {
    abort: () => stop('abort'),
    onHeadersReceived: headers.on, offHeadersReceived: headers.off, headersReceive: headers.on
  })
}
