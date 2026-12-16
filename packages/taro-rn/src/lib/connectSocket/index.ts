import { hostClient } from '../../utils/host'
import { sockets } from './local'

export function connectSocket (opts: Taro.connectSocket.Option) {
  const api = hostClient()?.taro
  return api?.connectSocket ? api.connectSocket(opts) : sockets.connectSocket(opts)
}
