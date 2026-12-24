import * as fs from 'expo-file-system/legacy'
import { fetch as expoFetch } from 'expo/fetch'
import { request } from '../src/lib/request'
import { downloadFile, uploadFile } from '../src/lib/transfers'
import { previewImage } from '../src/lib/previewImage'
import { canIUse } from '../src/lib/canIUse'

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/', FileSystemUploadType: { MULTIPART: 1 },
  createUploadTask: jest.fn(), createDownloadResumable: jest.fn()
}))

const url = 'https://example.com/a'
const original = global.fetch
afterEach(() => { global.fetch = original; jest.useRealTimers() })

it('checks concrete component tags, attributes and method option values', () => {
  for (const schema of ['request.object.method.GET', 'view', 'button', 'button.form-type.reset', 'scroll-view',
    'scroll-view.scroll-top', 'label.for', 'text.space.emsp', 'text.decode', 'slider.block-size', 'swiper.duration',
    'map.bindmarkertap', 'map.bindpoitap', 'map.binderror', 'input.bindconfirm', 'chooseVideo.object.compressed',
    'chooseMedia.object.count', 'getSystemInfoSync.success.fontSizeSetting']) {
    expect(canIUse(schema)).toBe(true)
  }
  for (const schema of ['button.open-type.contact', 'request.object.method.MISSING', 'constructor', 'view.fake', 'text.space.other']) {
    expect(canIUse(schema)).toBe(false)
  }
})

it('previews the first image by default and rejects invalid options asynchronously', async () => {
  const success = jest.fn()
  await expect(previewImage({ urls: [url], success })).resolves.toEqual({ errMsg: 'previewImage:ok' })
  expect(success).toHaveBeenCalledTimes(1)
  await expect(previewImage({ urls: [] })).rejects.toMatchObject({ errMsg: 'previewImage:fail invalid urls' })
})

it('prioritizes binary over default json and reports headers', async () => {
  const data = new Uint8Array([255, 0, 1]).buffer
  const header = { a: 'b' }
  global.fetch = jest.fn().mockResolvedValue({ status: 200, headers: header, arrayBuffer: () => data })
  const task = request({ url, responseType: 'arraybuffer' })
  const received = jest.fn()
  task.onHeadersReceived(received)
  await expect(task).resolves.toMatchObject({ data, header, statusCode: 200 })
  expect(received).toHaveBeenCalledWith({ header })
})

it('streams chunks and allows removing a listener', async () => {
  const read = jest.fn().mockResolvedValueOnce({ value: new Uint8Array([1]) }).mockResolvedValueOnce({ done: true })
  ;(expoFetch as jest.Mock).mockResolvedValue({ status: 200, body: { getReader: () => ({ read }) } })
  const task = request({ url, enableChunked: true })
  const a = jest.fn()
  const b = jest.fn()
  task.onChunkReceived(a)
  task.onChunkReceived(b)
  task.offChunkReceived(a)
  await task
  expect(a).not.toHaveBeenCalled()
  expect(b).toHaveBeenCalledWith({ data: new Uint8Array([1]).buffer })
})

it.each(['abort', 'timeout'])('finishes once on %s even if fetch ignores cancellation', async reason => {
  jest.useFakeTimers()
  global.fetch = jest.fn(() => new Promise(() => {}))
  const fail = jest.fn()
  const complete = jest.fn()
  const task = request({ url, timeout: 5, fail, complete })
  if (reason === 'timeout') jest.advanceTimersByTime(5)
  task.abort()
  task.abort()
  await expect(task).rejects.toEqual({ errMsg: 'request:fail ' + reason })
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledTimes(1)
  expect(jest.getTimerCount()).toBe(0)
})

it('forwards multipart progress, removes listeners and cancels the upload once', async () => {
  const cancelAsync = jest.fn()
  ;(fs.createUploadTask as jest.Mock).mockReturnValue({ cancelAsync, uploadAsync: () => new Promise(() => {}) })
  const task = uploadFile({ url, name: 'file', filePath: '/test.jpg', formData: { count: 2 } })
  const progress = jest.fn()
  task.onProgressUpdate(progress)
  const [, file, options, emit] = (fs.createUploadTask as jest.Mock).mock.calls[0]
  expect(file).toBe('file:///test.jpg')
  expect(options.parameters).toEqual({ count: '2' })
  const info = { totalBytesSent: 1, totalBytesExpectedToSend: 4 }
  emit(info)
  task.offProgressUpdate(progress)
  emit(info)
  task.abort()
  task.abort()
  await expect(task).rejects.toEqual({ errMsg: 'uploadFile:fail abort' })
  expect(cancelAsync).toHaveBeenCalledTimes(1)
  expect(progress).toHaveBeenCalledTimes(1)
  expect(progress).toHaveBeenCalledWith({ ...info, progress: 25 })
})

it('reports download bytes and ignores events after completion', async () => {
  const uri = 'file:///cache/test'
  ;(fs.createDownloadResumable as jest.Mock).mockReturnValue({
    downloadAsync: async () => ({ status: 201, uri, headers: {} })
  })
  const task = downloadFile({ url })
  const progress = jest.fn()
  task.onProgressUpdate(progress)
  const emit = (fs.createDownloadResumable as jest.Mock).mock.calls[0][3]
  const info = { totalBytesWritten: 6, totalBytesExpectedToWrite: 10 }
  emit(info)
  await expect(task).resolves.toMatchObject({ tempFilePath: uri, statusCode: 201 })
  emit(info)
  expect(progress).toHaveBeenCalledTimes(1)
  expect(progress).toHaveBeenCalledWith({ ...info, progress: 60 })
})

it('keeps request headers immutable and does not split the comma inside a cookie date', async () => {
  const cookie = 'sid=a; Expires=Thu, 01 Jan 2026 00:00:00 GMT'
  const header = { Accept: '*/*' }
  global.fetch = jest.fn().mockResolvedValue({ status: 200, headers: { 'Set-Cookie': cookie + ', lang=zh' }, json: () => ({}) })
  const res = await request({ url, method: 'POST', data: { a: 1 }, header })
  expect(header).toEqual({ Accept: '*/*' })
  expect(global.fetch).toHaveBeenCalledWith(url, expect.objectContaining({
    headers: { Accept: '*/*', 'Content-Type': 'application/json' }, body: '{"a":1}'
  }))
  expect(res.cookies).toEqual([cookie, 'lang=zh'])
})

it('runs interceptors in nested order with an isolated snapshot for each request', async () => {
  const { createHttpApi } = require('../src/lib/http')
  const a = createHttpApi()
  const b = createHttpApi()
  const order: string[] = []
  global.fetch = jest.fn().mockResolvedValue({ status: 200, json: () => 'ok' })
  a.addInterceptor(async chain => {
    order.push('first')
    chain.requestParams.header.trace = 'current-app'
    const response = await chain.proceed(chain.requestParams)
    order.push('last')
    return { ...response, data: response.data.toUpperCase() }
  })
  a.addInterceptor(async chain => {
    order.push('second')
    const response = await chain.proceed(chain.requestParams)
    order.push('third')
    return response
  })
  const success = jest.fn()
  const task = a.request({ url, success })
  a.cleanInterceptors()
  expect((await task).data).toBe('OK')
  expect(order).toEqual(['first', 'second', 'third', 'last'])
  expect(success).toHaveBeenCalledWith(expect.objectContaining({ data: 'OK' }))
  expect((await b.request({ url })).data).toBe('ok')
  expect((await a.request({ url })).data).toBe('ok')
  expect(global.fetch.mock.calls[0][1].headers.trace).toBe('current-app')
  expect(global.fetch.mock.calls[1][1].headers.trace).toBeUndefined()
})

it('aborting while an interceptor is waiting prevents the actual transport', async () => {
  const { createHttpApi } = require('../src/lib/http')
  const api = createHttpApi()
  global.fetch = jest.fn()
  api.addInterceptor(async chain => {
    await Promise.resolve()
    return chain.proceed(chain.requestParams)
  })
  const task = api.request({ url })
  task.abort()
  await expect(task).rejects.toEqual({ errMsg: 'request:fail abort' })
  expect(global.fetch).not.toHaveBeenCalled()
})
