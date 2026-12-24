import { events } from '../utils/task'
import { invoke, failure } from '../utils/result'
import SocketTask from './connectSocket/socketTask'

// Keep the legacy global socket and the connection quota local to this application.
export function createSocketApi () {
  let sequence = 0
  const active = new Set<SocketTask>()
  const opens = events<Taro.onSocketOpen.OpenCallbackResult>()
  const messages = events<Taro.onSocketMessage.CallbackResult>()
  const errors = events<Taro.onSocketError.CallbackResult>()
  const closes = events<Taro.onSocketClose.CallbackResult>()
  let primary: SocketTask | undefined
  // close() releases the slot before the native close event. Keep its owner
  // until a replacement takes over, even if that replacement also closes.
  let globalSocketId = 0

  function connectSocket (opts: Taro.connectSocket.Option) {
    let task: SocketTask
    try {
      if (typeof opts?.url !== 'string') throw new Error('connectSocket:fail parameter error: parameter.url should be String')
      if (active.size >= 2) throw new Error('同时最多发起 2 个 socket 请求，更多请参考文档。')
      task = new SocketTask(opts.url, Array.isArray(opts.protocols) ? opts.protocols : undefined, opts.header, sequence + 1)
      sequence++
    } catch (error) {
      const reason = failure('connectSocket', error)
      const rejected = Promise.reject<SocketTask>(reason)
      void rejected.catch(() => {
        try { opts?.fail?.(reason) } finally { opts?.complete?.(reason) }
      }).catch(console.error)
      const unavailable = (options: Taro.SocketTask.CloseOption = {}) => {
        try { options.fail?.(reason) } finally { options.complete?.(reason) }
      }
      return Object.assign(rejected, {
        readyState: 3, CLOSED: 3, OPEN: 1, CLOSING: 2, CONNECTING: 0, errMsg: reason.errMsg,
        send: unavailable, close: unavailable,
        onError: (fn: Taro.SocketTask.OnErrorCallback) => { void rejected.catch(fn).catch(console.error) },
        onMessage: () => {}, onOpen: () => {}, onClose: () => {}
      })
    }
    active.add(task)
    if (!primary) {
      primary = task
      globalSocketId = task.socketTaskId
      task.onOpen(event => { if (primary === task) opens.emit(event) })
      task.onMessage(event => { if (primary === task) messages.emit(event) })
      task.onError(event => { if (primary === task) errors.emit(event) })
      task.onClose(event => { if (globalSocketId === task.socketTaskId) closes.emit(event) })
    }
    task._destroyWhenClose = () => {
      active.delete(task)
      if (primary === task) primary = undefined
    }
    const result = { errMsg: task.errMsg, socketTaskId: task.socketTaskId, socketTask: task }
    const promise = Promise.resolve(task)
    void promise.then(() => {
      try { opts.success?.(result) } finally { opts.complete?.(result) }
    }).catch(console.error)
    const immediate = Object.assign(promise, {
      onOpen: task.onOpen, onError: task.onError, onMessage: task.onMessage, onClose: task.onClose,
      send: task.send.bind(task), close: task.close.bind(task),
      errMsg: task.errMsg, socketTaskId: task.socketTaskId, ws: task.ws,
      CLOSED: task.CLOSED, OPEN: task.OPEN, CLOSING: task.CLOSING, CONNECTING: task.CONNECTING
    })
    return Object.defineProperty(immediate, 'readyState', { get: () => task.readyState })
  }

  function sendSocketMessage (opts: Taro.sendSocketMessage.Option) {
    return invoke('sendSocketMessage', opts, () => new Promise<object>((resolve, reject) => {
      if (!primary) throw new Error('no socket')
      primary.send({ data: opts.data, success: () => resolve({}), fail: reject })
    }))
  }

  function closeSocket (opts: Taro.closeSocket.Option = {}) {
    return invoke('closeSocket', opts, () => new Promise<object>((resolve, reject) => {
      if (!primary) throw new Error('no socket')
      primary.close({ code: opts.code, reason: opts.reason, success: () => resolve({}), fail: reject })
    }))
  }

  return {
    connectSocket, sendSocketMessage, closeSocket,
    onSocketOpen: opens.on, onSocketMessage: messages.on, onSocketError: errors.on, onSocketClose: closes.on,
    dispose () {
      opens.close()
      messages.close()
      errors.close()
      closes.close()
      for (const task of active) {
        task.releaseListeners()
        task.close({ code: 1000, reason: 'application closed' })
      }
      active.clear()
      primary = undefined
    }
  }
}
