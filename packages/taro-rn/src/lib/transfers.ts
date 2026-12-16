import * as FileSystem from 'expo-file-system/legacy'
import { createTask, events } from '../utils/task'

function percent (bytes: number, total: number) {
  return total > 0 ? Math.max(0, Math.min(100, Math.round(100 * bytes / total))) : 0
}

export function uploadFile (opts: Taro.uploadFile.Option, path?: (uri: string) => string): Taro.UploadTask.UploadTaskPromise {
  const progress = events<Taro.UploadTask.OnProgressUpdateCallbackResult>()
  const task = createTask<Omit<Taro.uploadFile.SuccessCallbackResult, 'errMsg'>>('uploadFile', opts, async control => {
    if (!opts.url || !opts.filePath || !opts.name) throw new Error('invalid upload options')
    const parameters: Record<string, string> = {}
    for (const [key, value] of Object.entries(opts.formData ?? {})) parameters[key] = String(value)
    const uri = path ? path(opts.filePath) : opts.filePath.startsWith('/') ? 'file://' + opts.filePath : opts.filePath
    const transfer = FileSystem.createUploadTask(opts.url, uri, {
      httpMethod: 'POST', headers: opts.header, fieldName: opts.name,
      uploadType: FileSystem.FileSystemUploadType.MULTIPART, parameters
    }, info => progress.emit({ ...info, progress: percent(info.totalBytesSent, info.totalBytesExpectedToSend) }))
    control.onAbort(() => transfer.cancelAsync())
    const result = await transfer.uploadAsync()
    if (!result) throw new Error('abort')
    control.headers(result.headers)
    return { data: result.body, statusCode: result.status, header: result.headers }
  }, progress.close)
  return Object.assign(task, { onProgressUpdate: progress.on, offProgressUpdate: progress.off, progress: progress.on })
}

let downloadSequence = 0

export function downloadFile (opts: Taro.downloadFile.Option, path?: (uri: string) => string): Taro.DownloadTask.DownloadTaskPromise {
  const progress = events<Taro.DownloadTask.OnProgressUpdateCallbackResult>()
  const task = createTask<Omit<Taro.downloadFile.FileSuccessCallbackResult, 'errMsg'>>('downloadFile', opts, async control => {
    if (!opts.url) throw new Error('invalid url')
    const suffix = opts.url.split(/[?#]/)[0].match(/\.[a-z0-9]{1,10}$/i)?.[0] ?? ''
    if (!opts.filePath && !path && !FileSystem.cacheDirectory) throw new Error('cache unavailable')
    const target = path ? path(opts.filePath ?? '') : (opts.filePath || FileSystem.cacheDirectory)
    const dest = opts.filePath ? target! : target + 'download-' + Date.now() + '-' + (++downloadSequence) + suffix
    const transfer = FileSystem.createDownloadResumable(opts.url, dest, { headers: opts.header },
      info => progress.emit({ ...info, progress: percent(info.totalBytesWritten, info.totalBytesExpectedToWrite) }))
    control.onAbort(() => transfer.cancelAsync())
    const result = await transfer.downloadAsync()
    if (!result) throw new Error('abort')
    control.headers(result.headers)
    return { statusCode: result.status, header: result.headers, tempFilePath: result.uri, filePath: opts.filePath ?? '' }
  }, progress.close)
  return Object.assign(task, { onProgressUpdate: progress.on, offProgressUpdate: progress.off, progress: progress.on })
}
