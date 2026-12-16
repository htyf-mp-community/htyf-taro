import { withHost } from '../utils/host'
import { getStorageId } from '../utils/mmkvStorage'
import { imageDataURL, isBufferURL } from './bufferURL'
import { createFileApi } from './files'
import * as transfers from './transfers'

const applications = new Map<string, ReturnType<typeof createFileApi>>()

export function files () {
  const appId = getStorageId()
  let local = applications.get(appId)
  if (!local) {
    local = createFileApi(appId)
    applications.set(appId, local)
  }
  return local
}

export const uploadFile = withHost('uploadFile', (opts: Taro.uploadFile.Option) => transfers.uploadFile(opts, files().uploadPath))
export const downloadFile = withHost('downloadFile', (opts: Taro.downloadFile.Option) => transfers.downloadFile(opts, files().downloadPath))
export const getFileSystemManager = withHost('getFileSystemManager', () => files().api.getFileSystemManager())
export const saveFile = withHost('saveFile', (opts: Taro.saveFile.Option) => files().api.saveFile(opts))
export const removeSavedFile = withHost('removeSavedFile', (opts: Taro.removeSavedFile.Option) => files().api.removeSavedFile(opts))
export const getSavedFileInfo = withHost('getSavedFileInfo', (opts: Taro.getSavedFileInfo.Option) => files().api.getSavedFileInfo(opts))
export const getSavedFileList = withHost('getSavedFileList', (opts: Taro.getSavedFileList.Option = {}) => files().api.getSavedFileList(opts))
export const getFileInfo = withHost('getFileInfo', (opts: Taro.getFileInfo.Option) => files().api.getFileInfo(opts))
export const openDocument = withHost('openDocument', (opts: Taro.openDocument.Option) => files().api.openDocument(opts))

export function resolveImage (url: string) {
  if (!isBufferURL(url)) return url
  const data = getFileSystemManager().readFileSync(url)
  if (typeof data === 'string') throw new Error('expected binary image')
  return imageDataURL(new Uint8Array(data))
}
