import * as path from 'node:path'

import appLoader, { getAppConfig as _getAppConfig, getAppPages } from './app'
import componentLoader from './component'
import { globalAny, TransformType } from './types/index'
import { getCommonStyle, isNPMComponent, isPageFile, isSourceComponent } from './utils'

export function transform ({ src, filename, options }: TransformType) {
  let code = src
  const sourceDir = options?.sourceRoot || 'src'
  const entryName = options?.entry || 'app'
  const appPath = path.join(options.projectRoot, sourceDir, entryName)
  const basePath = path.join(options.projectRoot, sourceDir)
  // metro 起了多个 worker，内存不共享，每个 worker 需要去解析数据存在内存里面，内存有则不解析
  const isEntry = options.isEntryFile(filename)
  const relativeFile = path.relative(options.projectRoot, path.resolve(options.projectRoot, filename)).replace(/\\/g, '/')
  if (isEntry || globalAny.__taroAppPath !== appPath || !globalAny.__taroAppPages) {
    globalAny.__taroCommonStyle = getCommonStyle(appPath, basePath)
    const pages = getAppPages(appPath)
    globalAny.__taroAppPages = pages.map(item => sourceDir + item)
    globalAny.__taroAppPath = appPath
  }

  if (isEntry) {
    code = appLoader({
      filename: filename,
      projectRoot: options.projectRoot,
      sourceDir: sourceDir,
      appName: options.appName || 'apps',
      entryName: entryName,
      designWidth: options?.designWidth || 750,
      deviceRatio: options?.deviceRatio || {
        640: 2.34 / 2,
        750: 1,
        828: 1.81 / 2
      }
    })
  } else if (isPageFile(relativeFile, sourceDir) || isSourceComponent(relativeFile, code, sourceDir) || isNPMComponent(filename, code, options?.htyf)) {
    code = componentLoader({
      projectRoot: options.projectRoot,
      sourceCode: src,
      entryName,
      sourceDir: sourceDir,
      filename
    })
  }

  return options.nextTransformer({
    src: code,
    filename: filename,
    options: options,
    plugins: options.plugins
  })
}

export const getAppConfig = _getAppConfig
export { buildWorkers } from './workers'
export { getConfigFilePath } from './utils'
