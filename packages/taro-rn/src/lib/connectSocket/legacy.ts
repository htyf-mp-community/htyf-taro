import { withHost } from '../../utils/host'
import { sockets } from './local'

export const sendSocketMessage = withHost('sendSocketMessage', sockets.sendSocketMessage)
export const closeSocket = withHost('closeSocket', sockets.closeSocket)
export const onSocketOpen = withHost('onSocketOpen', sockets.onSocketOpen)
export const onSocketClose = withHost('onSocketClose', sockets.onSocketClose)
export const onSocketMessage = withHost('onSocketMessage', sockets.onSocketMessage)
export const onSocketError = withHost('onSocketError', sockets.onSocketError)
