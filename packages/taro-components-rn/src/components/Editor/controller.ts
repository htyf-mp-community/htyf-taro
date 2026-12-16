type Result = { errMsg: string } & Record<string, unknown>
type Options = {
  success?: (result: Result) => void
  fail?: (error: Result) => void
  complete?: (result: Result) => void
  [key: string]: unknown
}
type Command = { id: number, name: string, options: Record<string, unknown> }
type Request = { command: Command, callbacks: Options, timer: ReturnType<typeof setTimeout> }

// Only native code may resolve a local path, using the manager bound to this sandbox.
function imageOptions (options: Record<string, unknown>, read?: (path: string) => string) {
  const { src } = options
  if (typeof src !== 'string' || !src) throw new Error('expected image source')
  if (/^(?:https?:\/\/|data:image\/)/i.test(src)) return options
  if (!read || !/^(?:wxfile:\/\/(?:usr|tmp|buffer)\/|file:\/\/|\/)/.test(src)) throw new Error('invalid image source')
  const data = read(src)
  const type = data.startsWith('iVBORw0KGgo') ? 'png' : data.startsWith('/9j/') ? 'jpeg'
    : data.startsWith('R0lGOD') ? 'gif' : data.startsWith('UklGR') && data.slice(11, 16) === 'XRUJQ' ? 'webp' : null
  if (!type) throw new Error('unsupported image file')
  return { ...options, local: src, src: 'data:image/' + type + ';base64,' + data }
}

export function createEditorController (send: (message: Command) => void, read?: (path: string) => string) {
  let serial = 0
  let ready = false
  let stopped = ''
  const pending = new Map<number, Request>()

  function finish (id: number, detail?: object, error?: string) {
    const request = pending.get(id)
    if (!request) return
    pending.delete(id)
    clearTimeout(request.timer)
    const { callbacks, command } = request
    const result = { ...detail, errMsg: command.name + (error ? ':fail ' + error : ':ok') }
    try {
      try { (error ? callbacks.fail : callbacks.success)?.(result) } finally { callbacks.complete?.(result) }
    } catch (cause) { console.error('EditorContext callback error', cause) }
  }

  function dispatch (command: Command) {
    try {
      if (command.name === 'insertImage') command.options = imageOptions(command.options, read)
      send(command)
    } catch (error) {
      finish(command.id, {}, error instanceof Error ? error.message : 'send failed')
    }
  }

  function call (name: string, options: Options = {}) {
    const { success, fail, complete, ...data } = options
    const id = ++serial
    const command = { id, name, options: data }
    const timer = setTimeout(() => finish(id, {}, 'timeout'), 15000)
    pending.set(id, { command, callbacks: { success, fail, complete }, timer })
    if (stopped) finish(id, {}, stopped)
    else if (ready) dispatch(command)
  }
  const op = (name: string) => (options?: Options) => call(name, options)
  const context = {
    blur: op('blur'), clear: op('clear'), getContents: op('getContents'), getSelectionText: op('getSelectionText'),
    insertDivider: op('insertDivider'), insertImage: op('insertImage'), insertText: op('insertText'),
    redo: op('redo'), removeFormat: op('removeFormat'), setContents: op('setContents'), undo: op('undo'),
    format: (name: string, value?: unknown) => call('format', { name, value }),
    scrollIntoView: () => call('scrollIntoView')
  }
  return {
    context, finish,
    start () {
      if (ready || stopped) return false
      ready = true
      for (const request of [...pending.values()]) dispatch(request.command)
      return true
    },
    release (reason = 'editor released') {
      stopped = reason
      for (const id of [...pending.keys()]) finish(id, {}, reason)
    }
  }
}
