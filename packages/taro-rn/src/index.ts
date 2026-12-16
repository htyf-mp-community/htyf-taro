import { closeMedia } from './lib/mediaPreview'
import { closePhotoEditor } from './lib/photoScreen'
import { dismissLocation } from './lib/mapScreen'
import { installAssets } from './lib/assets'
import { installCanvas } from './lib/canvas'
import * as hostApis from './hostApis'
import * as api from './api'
import * as lib from './lib'
import { hostClient } from './utils/host'

const Taro = {
  ...hostApis,
  ...api,
  ...lib
}

// Page, navigation and component context methods belong to this sandbox's runtime.
const releaseCanvas = installCanvas()
const releaseAssets = installAssets()
hostClient()?.bindTaroRuntime?.(Taro, () => {
  closeMedia()
  closePhotoEditor()
  releaseAssets()
  releaseCanvas()
  lib.dismissScanner()
  dismissLocation()
}, (globalThis as typeof globalThis & { __taroAppConfig?: { workerPackage?: unknown } }).__taroAppConfig?.workerPackage)

export * from './hostApis'
export * from './api'
export * from './lib'

export default Taro
