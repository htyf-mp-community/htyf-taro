import { useEffect, useRef, useState } from 'react'
import Taro, { useRouter } from '@tarojs/taro'
import { Text, View } from '@tarojs/components'
import { Action, Actions, Control, confirmAction, Field, Hint, https } from './shared'
import { brotli, zip } from './archiveSamples.htyf'
import { descriptorAsync, descriptorSync, directoryAsync, directorySync, manager, savedExample } from './fileMethods.htyf'
import './index.scss'

function sampleFile() {
  const fs = Taro.getFileSystemManager()
  const filePath = 'wxfile://tmp/playground-' + Date.now() + '.txt'
  fs.writeFileSync(filePath, 'Hello, Taro Playground!', 'utf8')
  return filePath
}

async function archiveExample(method: string) {
  const fs = Taro.getFileSystemManager()
  const root = 'wxfile://tmp/archive-' + Date.now() + '-' + Math.random().toString(36).slice(2)
  const compressed = method.startsWith('readCompressed')
  const filePath = root + (compressed ? '/hello.br' : '/sample.zip')
  fs.mkdirSync(root, false)
  try {
    fs.writeFileSync(filePath, compressed ? brotli : zip, 'base64')
    if (method === 'unzip') {
      await fs.unzip({ zipFilePath: filePath, targetPath: root + '/out' })
      return fs.readFileSync(root + '/out/docs/hello.txt', 'utf8')
    }
    if (method === 'readZipEntry') return fs.readZipEntry({ filePath, entries: [{ path: 'docs/hello.txt', encoding: 'utf8' }] })
    const opts = { filePath, compressionAlgorithm: 'br' }
    if (method === 'readCompressedFileSync') return String.fromCharCode(...new Uint8Array(fs.readCompressedFileSync(opts)))
    const result = await fs.readCompressedFile(opts)
    if (!('data' in result)) throw result
    return String.fromCharCode(...new Uint8Array(result.data))
  } finally { fs.rmdirSync(root, true) }
}

export function Files() {
  const [temp, setTemp] = useState('')
  const [saved, setSaved] = useState('')
  const filePath = saved || temp
  return <>
    <Text className='demo-title'>压缩文件</Text>
    <Hint>读取内置 Brotli 和 ZIP 样本，完成后自动清理。压缩前后各限 8 MiB，ZIP 最多 256 项。</Hint>
    {['readCompressedFile', 'readCompressedFileSync', 'readZipEntry', 'unzip'].map(method =>
      <Action key={method} label={'FileSystemManager.' + method} disabled={!Taro.canIUse('FileSystemManager.' + method)}
        reason='当前宿主没有此解压方法，请使用已接入压缩文件服务的 RN SDK。' run={() => archiveExample(method)} />)}
    <Text className='demo-title'>目录与文件</Text>
    <Hint>每次只操作新建的示例文件。目录示例会写入、追加、复制、改名并截断文件。文件描述符示例会从头读取截断后的 5 个字节。完成后自动清理。</Hint>
    <Actions items={{
      '目录与文件 · 同步': directorySync,
      '目录与文件 · 异步': directoryAsync,
      '文件描述符 · 同步': descriptorSync,
      '文件描述符 · 异步': descriptorAsync,
      '同步保存、验证并删除': () => savedExample(true),
      '异步保存、验证并删除': () => savedExample(false)
    }} />
    <Text className='demo-title'>文件预览与持久保存</Text>
    <Hint>创建一份临时文本，读取、预览或移动到持久目录。只能删除本次保存的文件。</Hint>
    <Action label='创建并读取示例文件' disabled={!!filePath} run={() => {
      const path = sampleFile()
      setTemp(path)
      return Taro.getFileSystemManager().readFileSync(path, 'utf8')
    }} />
    <Action label='getFileInfo' disabled={!filePath} run={() => Taro.getFileInfo({ filePath })} />
    <Action label='openDocument' disabled={!filePath} run={() => Taro.openDocument({ filePath })} />
    <Action label='FileSystemManager.openDocument' disabled={!filePath} run={() => manager().openDocument({ filePath })} />
    <Action label='saveFile' disabled={!temp} run={async () => {
      const result = await Taro.saveFile({ tempFilePath: temp })
      if (!('savedFilePath' in result)) throw result
      setSaved(result.savedFilePath)
      setTemp('')
      return result
    }} />
    <Action label='getSavedFileList' run={async () => (await Taro.getSavedFileList({})).fileList.map(f => ({ size: f.size, createTime: f.createTime }))} />
    <Action label='getSavedFileInfo' disabled={!saved} run={() => Taro.getSavedFileInfo({ filePath: saved })} />
    <Action label='移除本次保存的文件' disabled={!saved} run={async () => {
      const result = await Taro.removeSavedFile({ filePath: saved })
      setSaved('')
      return result
    }} />
  </>
}

const modes = {
  RequestTask: { title: '请求', api: 'request' },
  UploadTask: { title: '上传', api: 'uploadFile' },
  DownloadTask: { title: '下载', api: 'downloadFile' }
}
type Mode = keyof typeof modes
type Operation = {
  abort?: () => void
  headers?: (on: boolean) => void
  data?: (on: boolean) => void
  setListening: (on: boolean) => void
}

// Keep the original Taro task until the request settles. Awaiting first loses
// abort and the event methods on the returned promise.
function watchTask(task: Taro.RequestTask<unknown> | Taro.UploadTask | Taro.DownloadTask, mode: Mode,
  displayHeaders: (s: string) => void, displayData: (s: string) => void): Operation {
  let chunks = 0, bytes = 0
  function header({ header }: { header: object }) {
    // Do not expose cookies, credentials or custom header values.
    displayHeaders('收到 ' + Object.keys(header).length + ' 个响应头 · ' +
      (Object.keys(header).find(k => k.toLowerCase() === 'content-type') || '无 Content-Type'))
  }
  function chunk({ data }: { data: ArrayBuffer }) {
    bytes += data.byteLength
    displayData('收到 ' + ++chunks + ' 块 · ' + bytes + ' 字节')
  }
  function progress({ progress }: { progress: number }) { displayData('传输进度 ' + progress + '%') }
  let attached = false
  const op: Operation = {
    setListening(on) {
      if (on === attached) return
      attached = on
      op.headers?.(on)
      op.data?.(on)
    }
  }
  if (typeof task.abort === 'function') op.abort = () => task.abort()
  if (typeof task.onHeadersReceived === 'function' && typeof task.offHeadersReceived === 'function') {
    op.headers = on => on ? task.onHeadersReceived(header) : task.offHeadersReceived(header)
  }
  if (mode === 'RequestTask' && 'onChunkReceived' in task &&
    typeof task.onChunkReceived === 'function' && typeof task.offChunkReceived === 'function') {
    op.data = on => on ? task.onChunkReceived(chunk) : task.offChunkReceived(chunk)
  } else if (mode !== 'RequestTask' && 'onProgressUpdate' in task &&
    typeof task.onProgressUpdate === 'function' && typeof task.offProgressUpdate === 'function') {
    op.data = on => on ? task.onProgressUpdate(progress) : task.offProgressUpdate(progress)
  }
  return op
}

export function Http() {
  const initial = useRouter().params.task
  const [mode, select] = useState<Mode>(initial === 'DownloadTask' || initial === 'UploadTask' ? initial : 'RequestTask')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, listen] = useState(true)
  const [headers, showHeaders] = useState('')
  const [data, showData] = useState('')
  const [status, showStatus] = useState('')
  const life = useRef<{ mounted: boolean, pending: boolean, active?: Operation }>({ mounted: true, pending: false }).current
  const { api, title } = modes[mode]
  const request = mode === 'RequestTask'
  const allowed = Taro.canIUse(api)
  const canUpload = mode !== 'UploadTask' || Taro.canIUse('getFileSystemManager')
  const chunked = request && Taro.canIUse('request.object.enableChunked')
  const canIntercept = Taro.canIUse('addInterceptor') && Taro.canIUse('cleanInterceptors')
  const reason = !allowed ? '当前宿主未提供 ' + api : !canUpload ? '当前宿主无法生成上传所需的示例文件。' : !/^https:\/\/[^\s/]+/i.test(url.trim()) ? '请填写可访问的 HTTPS 测试地址。' : ''
  useEffect(() => {
    life.mounted = true
    return () => {
      life.mounted = false
      life.active?.setListening(false)
      life.active?.abort?.()
      life.active = undefined
    }
  }, [life])

  function clear() { showStatus(''); showHeaders(''); showData('') }
  async function start(intercept: boolean) {
    if (life.pending || reason) return
    life.pending = true
    clear()
    setBusy(true)
    let temp = '', installed = false, count = 0
    try {
      const endpoint = https(url.trim())
      if (mode === 'UploadTask') {
        if (!await confirmAction('向 ' + endpoint + ' 上传内容为 Hello, Taro Playground! 的文本文件？') || !life.mounted) return '已取消上传'
        temp = sampleFile()
      }
      if (intercept) {
        Taro.addInterceptor(chain => {
          if (chain.requestParams.url === endpoint) count++
          return chain.proceed(chain.requestParams)
        })
        installed = true
      }
      const task = request ? Taro.request({ url: endpoint, enableChunked: chunked, timeout: 30000 })
        : mode === 'UploadTask' ? Taro.uploadFile({ url: endpoint, name: 'file', filePath: temp, timeout: 30000 })
        : Taro.downloadFile({ url: endpoint, timeout: 30000 })
      const op = watchTask(task, mode,
        info => { if (life.active === op) showHeaders(info) },
        info => { if (life.active === op) showData(info) })
      life.active = op
      op.setListening(listening)
      showStatus(title + '中…')
      const result = await task
      if (mode === 'DownloadTask' && 'tempFilePath' in result) temp = result.tempFilePath
      if (life.mounted) showStatus('HTTP ' + result.statusCode + (intercept ? ' · 拦截 ' + count + ' 次' : ''))
    } catch (error) {
      const message = (error as TaroGeneral.CallbackResult)?.errMsg || String(error)
      if (life.mounted) showStatus(message)
      return message.includes(':fail') ? message : 'fail · ' + message
    } finally {
      life.active?.setListening(false)
      life.active = undefined
      if (installed) Taro.cleanInterceptors()
      if (temp) {
        try { Taro.getFileSystemManager().unlinkSync(temp) } catch { /* temporary file may already be released */ }
      }
      life.pending = false
      if (life.mounted) setBusy(false)
    }
  }
  const active = life.active
  return <>
    <View className='demo-controls'>
      {(Object.keys(modes) as Mode[]).map(key => <Control key={key} label={modes[key].title} active={mode === key}
        disabled={busy} run={() => { clear(); select(key) }} />)}
    </View>
    <View className='demo-card'>
      <Text className='demo-link'>{mode}</Text>
      <Field label='测试服务器 HTTPS 地址' value={url} change={setUrl} />
      <Hint>{request ? 'GET 请求，分块仅统计字节数。拦截演示完成后会清除拦截器。' :
        mode === 'UploadTask' ? '只上传示例生成的文本，发送前需要确认。' : '下载到临时文件，读取状态后自动清理。'}</Hint>
      <Action key={mode} label={'开始' + title} disabled={!!reason || busy} reason={reason} run={() => start(false)} />
      {request && <Action label='安装拦截器并请求' disabled={!!reason || busy || !canIntercept}
        reason={!canIntercept ? '当前宿主未提供拦截器。' : ''} run={() => start(true)} />}
      <View className='demo-controls'>
        <Control label={listening ? '停止监听' : '恢复监听'} disabled={!allowed || !!active && !active.headers && !active.data}
          run={() => { active?.setListening(!listening); listen(!listening) }} />
        <Control label={'取消' + title} disabled={!active?.abort} run={() => active?.abort?.()} />
      </View>
      <Hint>{!active ? '任务运行时可取消。' : !active.abort ? '此任务不提供取消方法。' : '可取消进行中的任务。'}
        {listening ? '默认监听响应头和' + (request ? '分块。' : '进度。') : '已停止监听，任务仍可执行。'}</Hint>
      {request && !chunked && <Hint>当前宿主不支持分块传输，将使用普通请求。</Hint>}
      {active && !active.headers && <Hint>当前任务不支持响应头监听。</Hint>}
      {active && !active.data && <Hint>当前任务不支持{request ? '分块' : '进度'}监听。</Hint>}
      {!!status && <Text className='demo-output'>{status}</Text>}
      {!!headers && <Text className='demo-list'>{headers}</Text>}
      {!!data && <Text className='demo-list'>{data}</Text>}
    </View>
    <Action label='打开请求与缓存示例' run={() => Taro.navigateTo({ url: '/playground/pages/apis/pages/network/request/index' })} />
  </>
}

// These legacy global listeners have no off API. Install once, detach the UI on leave.
let notifySocket: ((v: string) => void) | undefined
let installed = false
function listenSocket() {
  if (installed) return
  Taro.onSocketOpen(() => notifySocket?.('已连接'))
  Taro.onSocketMessage(res => notifySocket?.(typeof res.data === 'string' ? res.data.slice(0, 320) : '收到二进制消息'))
  Taro.onSocketError(e => notifySocket?.(e.errMsg))
  Taro.onSocketClose(() => notifySocket?.('连接关闭'))
  installed = true
}

export function Socket() {
  const [url, setUrl] = useState('')
  const [data, setData] = useState('Hello, Taro!')
  const [status, setStatus] = useState('未连接')
  const socket = useRef<Taro.SocketTask | null>(null)
  useEffect(() => {
    notifySocket = setStatus
    return () => {
      notifySocket = undefined
      socket.current?.close({ code: 1000 })
      socket.current = null
    }
  }, [])
  return <>
    <Field label='WebSocket 地址（wss://）' value={url} change={setUrl} />
    <Text className='demo-output'>{status}</Text>
    <Action label='连接并监听' run={async () => {
      if (!/^wss:\/\/[^\s/]+/i.test(url)) throw Error('请先填写 wss:// 地址')
      if (socket.current) throw Error('请先关闭当前连接')
      listenSocket()
      const task = await Taro.connectSocket({ url })
      if (notifySocket !== setStatus) {
        task.close({ code: 1000 })
        return
      }
      socket.current = task
      task.onClose(() => { if (socket.current === task) socket.current = null })
    }} />
    <Field label='待发送文本' value={data} change={setData} />
    <Actions items={{
      sendSocketMessage: () => Taro.sendSocketMessage({ data }),
      closeSocket: () => Taro.closeSocket({ code: 1000 })
    }} />
  </>
}
