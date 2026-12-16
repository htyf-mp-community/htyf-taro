import { createTask, events, type Control } from '../utils/task'

function serialize (params: Record<string, unknown> | string) {
  if (typeof params === 'string') return params
  return Object.keys(params).map(key =>
    encodeURIComponent(key) + '=' + encodeURIComponent(String(params[key]))
  ).join('&')
}

async function send (options: Taro.RequestParams, control: Control, emit: (chunk: { data: ArrayBuffer }) => void) {
  const { header = {}, data } = options
  let { url } = options
  const method = (options.method ?? 'GET').toUpperCase()
  if (!url) throw new Error('invalid url')
  const typeKey = Object.keys(header).find(key => key.toLowerCase() === 'content-type')
  const headers = typeKey ? header : { ...header, 'Content-Type': 'application/json' }
  const params: RequestInit & { cache?: string } = {
    method, headers, credentials: options.credentials, mode: options.mode, cache: options.cache
  }
  if (method === 'GET' && data != null) {
    const query = serialize(data as Record<string, unknown>)
    if (query) {
      const [base, ...fragment] = url.split('#')
      url = base + (base.includes('?') ? '&' : '?') + query +
        (fragment.length ? '#' + fragment.join('#') : '')
    }
  } else if (method !== 'HEAD' && data != null) {
    const contentType = String(headers[typeKey ?? 'Content-Type']).toLowerCase()
    if (typeof data === 'string' || data instanceof ArrayBuffer) params.body = data
    else if (contentType.startsWith('application/x-www-form-urlencoded')) params.body = serialize(data as Record<string, unknown>)
    else params.body = JSON.stringify(data)
  }
  const controller = new AbortController()
  params.signal = controller.signal
  control.onAbort(() => controller.abort())
  // React Native's default fetch buffers the entire body.
  const transport: typeof fetch = options.enableChunked ? require('expo/fetch').fetch : fetch
  const response = await transport(url, params)
  const responseHeaders: Record<string, string> = {}
  if (response.headers?.forEach) response.headers.forEach((value, key) => { responseHeaders[key] = value })
  else Object.assign(responseHeaders, response.headers)
  control.headers(responseHeaders)
  let body: unknown
  if (options.enableChunked) {
    const reader = (response as Response & {
      body?: { getReader(): { read(): Promise<IteratorResult<Uint8Array>> } }
    }).body?.getReader()
    if (!reader) throw new Error('chunked response unavailable')
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      emit({ data: new Uint8Array(value).buffer })
    }
    body = new ArrayBuffer(0)
  } else if (options.responseType === 'arraybuffer') {
    body = await response.arrayBuffer()
  } else if ((options.dataType ?? 'json') === 'json') {
    const backup = response.clone?.()
    try { body = await response.json() } catch (error) {
      if (!backup) throw error
      body = await backup.text()
    }
  } else {
    body = await response.text()
  }
  const allCookies = (response.headers as { getSetCookie?: () => string[] })?.getSetCookie?.()
  const cookieKey = Object.keys(responseHeaders).find(key => key.toLowerCase() === 'set-cookie')
  // Expires dates contain commas. Split only at the start of another cookie name.
  const combined = cookieKey && responseHeaders[cookieKey]
  const cookies = allCookies ?? (combined ? combined.split(/,\s*(?=[^=;,\s]+=)/) : [])
  return { errMsg: 'request:ok', data: body, statusCode: response.status, header: responseHeaders, cookies }
}

export const interceptors: Taro.interceptors = {
  async logInterceptor (chain) {
    const { method = 'GET', url } = chain.requestParams
    // Do not print headers, payloads or query strings to host logs.
    const path = url.split(/[?#]/)[0]
    console.log('request', method, path)
    const response = await chain.proceed(chain.requestParams)
    console.log('response', response.statusCode, path)
    return response
  },
  async timeoutInterceptor (chain) {
    // The outer RequestTask owns the timeout and cancels the native transport.
    return chain.proceed(chain.requestParams)
  }
}

type ResponseValue = Taro.request.SuccessCallbackResult<unknown>
export type RequestCache = (options: Taro.RequestParams, request: () => Promise<ResponseValue>, control: Control) =>
  Promise<ResponseValue>

export function createHttpApi (cache?: RequestCache) {
  const handlers: Taro.interceptor[] = []
  function addInterceptor (fn: Taro.interceptor) {
    if (typeof fn !== 'function') throw new TypeError('addInterceptor:fail invalid interceptor')
    handlers.push(fn)
  }
  function cleanInterceptors () { handlers.length = 0 }

  function request<T = any, U = any> (options: Taro.request.Option<T, U>): Taro.RequestTask<T> {
    const chunks = events<{ data: ArrayBuffer }>()
    const pipeline = handlers.slice()
    const task = createTask<Omit<Taro.request.SuccessCallbackResult<T>, 'errMsg'>>('request', options, async control => {
      async function dispatch (index: number, requestParams: Taro.RequestParams): Promise<Taro.request.SuccessCallbackResult<T>> {
        if (control.stopped()) throw new Error('abort')
        if (index === pipeline.length) {
          // User interceptors may change the route or body. Cache the request that
          // reaches the transport and keep abort, timeout and headers on one task.
          const run = () => send(requestParams, control, chunks.emit)
          return (cache ? cache(requestParams, run, control) : run()) as Promise<Taro.request.SuccessCallbackResult<T>>
        }
        let called = false
        return pipeline[index]({
          index, requestParams, interceptors: pipeline,
          proceed (next = requestParams) {
            if (called) return Promise.reject(new Error('proceed called twice'))
            called = true
            return dispatch(index + 1, next)
          }
        })
      }
      const result = await dispatch(0, { ...options, header: { ...options?.header } })
      if (!result || typeof result !== 'object') throw new Error('interceptor returned an invalid response')
      return result
    }, chunks.close)
    return Object.assign(task, { onChunkReceived: chunks.on, offChunkReceived: chunks.off })
  }

  return { request, addInterceptor, cleanInterceptors, interceptors }
}

export const localHttp = createHttpApi()
