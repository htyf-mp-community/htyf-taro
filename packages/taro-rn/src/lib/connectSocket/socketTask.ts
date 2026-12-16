import { events } from '../../utils/task'
import { failure } from '../../utils/result'

function run (name: string, opts: Taro.SocketTask.CloseOption, work: () => void) {
  try {
    work()
  } catch (error) {
    const result = failure(name, error)
    try { opts.fail?.(result) } finally { opts.complete?.(result) }
    return
  }
  const result = { errMsg: name + ':ok' }
  try { opts.success?.(result) } finally { opts.complete?.(result) }
}

export default class SocketTask implements Taro.SocketTask {
  readonly ws: WebSocket
  readonly errMsg = 'connectSocket:ok'
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3
  private opened = events<Taro.SocketTask.OnOpenCallbackResult>()
  private closed = events<Taro.SocketTask.OnCloseCallbackResult>()
  private incoming = events<Taro.SocketTask.OnMessageCallbackResult>()
  private errors = events<Taro.SocketTask.OnErrorCallbackResult>()
  private closeDetail?: { code: number, reason: string }
  _destroyWhenClose?: () => void
  onOpen = this.opened.on
  onClose = this.closed.on
  onMessage = this.incoming.on
  onError = this.errors.on

  constructor (url: string, protocols: string[] | undefined, header: Record<string, string> | undefined,
    readonly socketTaskId: number) {
    this.ws = new WebSocket(url, protocols, header ? { headers: header } : undefined)
    Object.assign(this.ws, { binaryType: 'arraybuffer' })
    this.ws.onopen = () => this.opened.emit({ header: {} })
    this.ws.onmessage = event => this.incoming.emit({ data: event.data })
    this.ws.onerror = () => this.errors.emit({ errMsg: 'WebSocket:fail connection error' })
    this.ws.onclose = event => {
      this._destroyWhenClose?.()
      this.closed.emit(this.closeDetail ?? { code: event.code ?? 1006, reason: event.reason ?? '' })
      this.releaseListeners()
    }
  }

  get readyState () { return this.ws.readyState }

  send (opts: Taro.SocketTask.SendOption) {
    run('sendSocketMessage', opts, () => {
      if (this.readyState !== this.OPEN) throw new Error('socket is not open')
      this.ws.send(opts.data)
    })
  }

  close (opts: Taro.SocketTask.CloseOption = {}) {
    run('closeSocket', opts, () => {
      const { code = 1000, reason = '' } = opts
      this.closeDetail = { code, reason }
      try { this.ws.close(code, reason) } catch (error) { this.closeDetail = undefined; throw error }
      this._destroyWhenClose?.()
    })
  }

  releaseListeners () {
    this.opened.close()
    this.incoming.close()
    this.errors.close()
    this.closed.close()
  }
}
