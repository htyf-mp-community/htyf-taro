import { Server, WebSocket } from 'mock-socket'

import * as connectSocket from '../src/lib/connectSocket'

const Taro = Object.assign({}, connectSocket)

describe('websocket', () => {
  beforeEach(() => {
    global.WebSocket = WebSocket
  })

  test('url should be string', () => {
    const success = jest.fn()
    const fail = jest.fn()
    const complete = jest.fn()

    expect.assertions(6)

    return Taro.connectSocket({
      // @ts-ignore
      url: {},
      success,
      fail,
      complete
    }).catch(err => {
      const expectErrMsg = 'connectSocket:fail parameter error: parameter.url should be String'
      expect(success.mock.calls.length).toBe(0)
      expect(fail.mock.calls.length).toBe(1)
      expect(fail.mock.calls[0][0]).toEqual({ errMsg: expectErrMsg })
      expect(complete.mock.calls.length).toBe(1)
      expect(complete.mock.calls[0][0]).toEqual({ errMsg: expectErrMsg })
      expect(err.errMsg).toMatch(expectErrMsg)
    })
  })

  test('should not keep more than 2 connection', async () => {
    const success = jest.fn()
    const fail = jest.fn()
    const complete = jest.fn()

    expect.assertions(8)

    const socketTaskOne = await Taro.connectSocket({ url: 'wss://localhost:8080', success })
    expect(success.mock.calls[0][0])
      .toEqual({ socketTaskId: 1, socketTask: socketTaskOne, errMsg: 'connectSocket:ok' })

    const socketTaskTwo = await Taro.connectSocket({ url: 'wss://localhost:8090', success })
    expect(success.mock.calls[1][0])
      .toEqual({ socketTaskId: 2, socketTask: socketTaskTwo, errMsg: 'connectSocket:ok' })

    await Taro.connectSocket({
      url: 'wss://localhost:9080',
      success,
      complete,
      fail
    }).catch(err => {
      const expectErrMsg = 'connectSocket:fail 同时最多发起 2 个 socket 请求，更多请参考文档。'
      expect(success.mock.calls.length).toBe(2)
      expect(fail.mock.calls.length).toBe(1)
      expect(fail.mock.calls[0][0]).toEqual({ errMsg: expectErrMsg })
      expect(complete.mock.calls.length).toBe(1)
      expect(complete.mock.calls[0][0]).toEqual({ errMsg: expectErrMsg })
      expect(err.errMsg).toMatch(expectErrMsg)
    })

    socketTaskOne.close({})
    socketTaskTwo.close({})
  })

  test('connection关闭的时候会重置总的socketTask数量', async () => {
    const success = jest.fn()
    const fail = jest.fn()
    const complete = jest.fn()

    expect.assertions(7)

    const socketTaskOne = await Taro.connectSocket({ url: 'wss://localhost:8080', success })
    expect(success.mock.calls.length).toBe(1)
    socketTaskOne.close({})

    const socketTaskTwo = await Taro.connectSocket({ url: 'wss://localhost:8090', success })
    expect(success.mock.calls.length).toBe(2)

    const socketTaskThree = await Taro.connectSocket({
      url: 'wss://localhost:9080',
      success,
      complete,
      fail
    })
    expect(success.mock.calls.length).toBe(3)
    expect(fail.mock.calls.length).toBe(0)
    expect(complete.mock.calls.length).toBe(1)
    expect(success.mock.calls[2][0])
      .toEqual(expect.objectContaining({
        socketTask: socketTaskThree,
        errMsg: 'connectSocket:ok'
      }))
    expect(complete.mock.calls[0][0])
      .toEqual(expect.objectContaining({
        socketTask: socketTaskThree,
        errMsg: 'connectSocket:ok'
      }))

    socketTaskTwo.close({})
    socketTaskThree.close({})
  })

  test('should work basically', (done) => {
    const fakeURL = 'wss://localhost:8080'
    const mockServer = new Server(fakeURL)
    const connected = jest.fn()
    const success = jest.fn()
    const complete = jest.fn()
    const msg = 'hey gay!'
    const msg2 = 'hey gay!gay!'

    expect.assertions(11)

    mockServer.on('connection', connected)

    mockServer.on('message', message => {
      expect(message).toMatch(msg)
      mockServer.send(msg2)
    })

    Taro.connectSocket({
      url: fakeURL,
      success,
      complete
    }).then(socketTask => {
      const socketTaskSend = jest.spyOn(socketTask.ws, 'send')
      const socketTaskClose = jest.spyOn(socketTask.ws, 'close')
      const closeCode = 100
      const closeReason = 'hey'

      socketTask.onOpen(() => {
        socketTask.send({
          data: msg,
          success: (res) => {
            expect(socketTaskSend).toHaveBeenCalled()
            expect(res.errMsg).toMatch('sendSocketMessage:ok')
          },
        })
      })

      socketTask.onMessage(res => {
        expect(res.data).toMatch(msg2)
        socketTask.close({
          code: closeCode,
          reason: closeReason,
          success: (res) => {
            expect(socketTaskClose).toHaveBeenCalled()
            expect(res.errMsg).toMatch('closeSocket:ok')
          },
        })
      })

      socketTask.onClose(({ code, reason }) => {
        const expectMsg = 'connectSocket:ok'
        expect(connected.mock.calls.length).toBe(1)
        expect(success.mock.calls[0][0].errMsg).toMatch(expectMsg)
        expect(complete.mock.calls[0][0].errMsg).toMatch(expectMsg)
        expect(code).toBe(closeCode)
        expect(reason).toBe(closeReason)
        done()
      })
    })
  })
})

test('late events after reconnect stay out of global listeners without losing task close', async () => {
  const { createSocketApi } = require('../src/lib/sockets')
  const original = global.WebSocket
  global.WebSocket = class {
    readyState = 1
    close () { this.readyState = 2 }
  } as any
  const api = createSocketApi()
  const opened = jest.fn(), message = jest.fn(), error = jest.fn(), closed = jest.fn(), oldClosed = jest.fn()
  api.onSocketOpen(opened)
  api.onSocketMessage(message)
  api.onSocketError(error)
  api.onSocketClose(closed)
  try {
    const url = 'wss://localhost:3134'
    const first = await api.connectSocket({ url })
    first.onClose(oldClosed)
    await api.closeSocket()
    const second = await api.connectSocket({ url })
    second.ws.onopen()
    first.ws.onopen()
    first.ws.onerror()
    first.ws.onmessage({ data: 'old' })
    first.ws.onclose({ code: 1000 })
    second.ws.onmessage({ data: 'new' })
    expect(opened).toHaveBeenCalledTimes(1)
    expect(message.mock.calls).toEqual([[{ data: 'new' }]])
    expect(error).not.toHaveBeenCalled()
    expect(closed).not.toHaveBeenCalled()
    expect(oldClosed).toHaveBeenCalledTimes(1)
    await api.closeSocket()
    second.ws.onclose({ code: 1000 })
    expect(closed).toHaveBeenCalledTimes(1)
  } finally {
    api.dispose()
    global.WebSocket = original
  }
})

test('socket methods are available before await and isolated per app', async () => {
  const { createSocketApi } = require('../src/lib/sockets')
  const a = createSocketApi()
  const b = createSocketApi()
  const opts = { url: 'wss://localhost:3041' }
  const p = a.connectSocket(opts)
  expect(typeof p.onMessage).toBe('function')
  expect(typeof p.send).toBe('function')
  await a.connectSocket(opts)
  const other = await b.connectSocket(opts)
  const one = await p
  const close = jest.spyOn(one.ws, 'close')
  const keep = jest.spyOn(other.ws, 'close')
  a.dispose()
  expect(close).toHaveBeenCalledTimes(1)
  expect(keep).not.toHaveBeenCalled()
  b.dispose()
})

test('global and task listeners coexist and the global socket stays in its own app', async () => {
  const { createSocketApi } = require('../src/lib/sockets')
  const a = createSocketApi()
  const b = createSocketApi()
  const url = 'wss://localhost:3133'
  const server = new Server(url)
  const seen = jest.fn(), other = jest.fn()
  try {
    const opened = new Promise(resolve => a.onSocketOpen(resolve))
    const globalMessage = new Promise(resolve => a.onSocketMessage(resolve))
    b.onSocketMessage(other)
    const task = a.connectSocket({ url })
    task.onMessage(seen)
    const message = new Promise(resolve => task.onMessage(resolve))
    await opened
    expect(task.readyState).toBe(task.OPEN)
    expect((await task).socketTaskId).toBe(task.socketTaskId)
    server.on('message', data => server.send(data))
    await a.sendSocketMessage({ data: 'test' })
    await expect(globalMessage).resolves.toEqual({ data: 'test' })
    await expect(message).resolves.toEqual({ data: 'test' })
    expect(seen).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()
    await expect(a.closeSocket()).resolves.toEqual({ errMsg: 'closeSocket:ok' })
    await expect(a.sendSocketMessage({ data: 'late' })).rejects.toMatchObject({ errMsg: 'sendSocketMessage:fail no socket' })
  } finally { a.dispose(); b.dispose(); server.stop() }
})
