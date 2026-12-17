export type Callbacks<T> = {
  success?: (result: T & { errMsg: string }) => void
  fail?: (error: { errMsg: string }) => void
  complete?: (result: { errMsg: string }) => void
}

export function failure (name: string, cause: unknown) {
  const message = cause && typeof cause === 'object' && 'errMsg' in cause
    ? String(cause.errMsg) : cause instanceof Error ? cause.message : String(cause)
  return { errMsg: message.startsWith(name + ':fail') ? message : name + ':fail ' + message }
}

/** Invoke callbacks on a separate branch. A throw in success must never re-enter fail. */
export function invoke<T extends object> (name: string, options: Callbacks<T> | undefined, work: () => T | Promise<T>) {
  let operation: Promise<T>
  try { operation = Promise.resolve(work()) } catch (error) { operation = Promise.reject(error) }
  const result = operation.then(
    data => ({ errMsg: name + ':ok', ...data }),
    cause => { throw failure(name, cause) }
  )
  if (options) {
    void result.then(
      data => { try { options.success?.(data) } finally { options.complete?.(data) } },
      error => { try { options.fail?.(error) } finally { options.complete?.(error) } }
    ).catch(error => console.error(name + ' callback error', error))
  }
  return result
}
