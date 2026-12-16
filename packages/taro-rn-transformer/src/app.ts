import * as fs from 'node:fs'
import { createRequire } from 'node:module'
import * as path from 'node:path'

import { isEmptyObject, readPageConfig } from '@tarojs/helper'
import { camelCase } from 'lodash'

import { workerEntry } from './workers'
import { AppConfig, TransformEntry } from './types/index'
import { getConfigContent, getConfigFilePath, parseBase64Image } from './utils'

function getPagesResource (appPath: string, basePath: string, pathPrefix: string) {
  const importPages: string[] = []
  const screenPages: string[] = []
  const importConfigs: string[] = []
  const pages = getAppPages(appPath)

  pages.forEach((item, index) => {
    const pagePath = item.startsWith('/') ? item : `/${item}`
    const screenName = `__taroPage${index}`
    const importScreen = `const ${screenName} = loadDefault(require('.${pathPrefix}${pagePath}'))`
    importPages.push(importScreen)
    screenPages.push(pagePath)
    const configFile = getConfigFilePath(path.join(basePath, pagePath))
    const screenConfigName = `${screenName}Config`
    if (fs.existsSync(configFile)) {
      importConfigs.push(`import ${screenConfigName} from '.${pathPrefix}${pagePath}.config'`)
    } else {
      let result = {}
      try {
        result = readPageConfig(configFile)
      } catch (err) {} // eslint-disable-line no-empty
      importConfigs.push(`const ${screenConfigName} = ${JSON.stringify(result)}`)
    }
  })
  return {
    screenPages,
    importPages,
    importConfigs
  }
}

function getPageComponent (pagePath: string, index: number, tabs: Set<string>) {
  const screen = `__taroPage${index}`
  const screenConfigName = `${screen}Config`
  return `createPageConfig(${screen},{...${screenConfigName},pagePath:'${pagePath}'}${tabs.has(pagePath) ? ',CustomTabBar' : ''})`
}

function getPageScreen (pagePath: string, index: number, tabs: Set<string>) {
  const screen = camelCase(pagePath)
  const screenComponent = getPageComponent(pagePath, index, tabs)
  return `{name:'${screen}',pagePath:'${pagePath}',component:${screenComponent}}`
}

export function getAppConfig (appPath: string) {
  // 读取配置文件内容
  if (!appPath) {
    throw new Error('缺少 app 全局配置文件，请检查！')
  }
  const appConfig: AppConfig = getConfigContent(appPath)
  if (isEmptyObject(appConfig)) {
    throw new Error('缺少 app 全局配置，请检查！')
  }
  if (appConfig && (!appConfig.pages || !appConfig.pages.length)) {
    throw new Error('全局配置缺少 pages 字段，请检查！')
  }
  return appConfig
}

export function getAppPages (appPath: string) {
  const config = getAppConfig(appPath)
  const pages = [...config.pages]
  // 分包路由，也需要处理
  const subPackages = config.subPackages || config.subpackages || []
  subPackages.forEach(item => {
    const subRoot = item.root.endsWith('/') ? item.root : `${item.root}/`
    const subPages = item.pages
    subPages.forEach(itm => {
      pages.push(subRoot + itm.replace(/^\//, ''))
    })
  })
  const routes = new Map<string, string>()
  for (const item of pages) {
    const page = item.startsWith('/') ? item : `/${item}`
    const name = camelCase(page)
    if (!name || name === 'tabNav' || routes.has(name)) {
      throw new Error(`页面路由名称冲突: ${page} 与 ${routes.get(name) || name}，请检查 pages 和 subPackages`)
    }
    routes.set(name, page)
  }
  const tabs = new Set<string>()
  for (const tab of config.tabBar?.list || []) {
    const page = '/' + tab.pagePath.replace(/^\//, '')
    if (routes.get(camelCase(page)) !== page || tabs.has(page)) {
      throw new Error(`tabBar 页面未注册或重复: ${page}`)
    }
    tabs.add(page)
  }
  return [...routes.values()]
}

function getFormatTabBar (appPath: string, projectRoot: string) {
  const config = getAppConfig(appPath)
  const tabbar = { ...config.tabBar }
  const tabList :any = []
  if (tabbar && tabbar.list && Array.isArray(tabbar.list)) {
    tabbar.list.forEach((source) => {
      const item = { ...source }
      if (item.iconPath && !item.iconPath.startsWith('data:imag') && !(/^http|https/).test(item.iconPath)) {
        item.iconPath = parseBase64Image(item.iconPath, projectRoot)
      }
      if (item.selectedIconPath && !item.selectedIconPath.startsWith('data:imag') && !(/^http|https/).test(item.selectedIconPath)) {
        item.selectedIconPath = parseBase64Image(item.selectedIconPath, projectRoot)
      }
      tabList.push(item)
    })
  }
  tabbar.list = tabList
  return tabbar
}

function getTaroVersion (projectRoot: string): string {
  try {
    return createRequire(path.resolve(projectRoot, 'package.json'))('@tarojs/taro/package.json').version
  } catch {
    // A standalone build may have only the compiler's Taro packages installed.
    return require('@tarojs/helper/package.json').version
  }
}

function buildWidth (width: TransformEntry['designWidth']) {
  if (typeof width !== 'function') return JSON.stringify(width)
  // JSON.stringify drops functions. Preserve self-contained callbacks, including
  // the object-method shorthand commonly used in config/index.ts.
  const source = Function.prototype.toString.call(width)
  return /^designWidth\s*\(/.test(source) ? `({${source}}).designWidth` : `(${source})`
}

export default function generateEntry ({
  filename,
  projectRoot,
  sourceDir,
  appName,
  entryName,
  designWidth,
  deviceRatio
}: TransformEntry) {
  // 文件后缀
  const filePath = path.basename(filename).replace(path.extname(filename), '')
  const basePath = path.join(projectRoot, sourceDir)
  const appPath = path.join(projectRoot, sourceDir, entryName)

  const pathPrefix = filePath.indexOf(sourceDir) > -1 ? '' : `/${sourceDir}`
  const pages = getPagesResource(appPath, basePath, pathPrefix)
  const importPageList = pages.importPages.join(';')
  const importPageConfig = pages.importConfigs.join(';')
  const routeList = pages.screenPages
  const appComponentPath = `./${sourceDir}/${entryName}`

  const appTabBar = getFormatTabBar(appPath, basePath)
  const workers = workerEntry(basePath, getAppConfig(appPath).workers, !!process.env.APP_EXPOSES_OPTIONS)
  const tabs = new Set<string>()
  if (appTabBar.custom) {
    for (const item of appTabBar.list) tabs.add('/' + item.pagePath.replace(/^\//, ''))
  }
  let code = []
  if (!process.env.APP_EXPOSES_OPTIONS) {
    code.push(`
      import 'react-native-gesture-handler'
      import { AppRegistry } from 'react-native'
    `)
  }

  code.push(`
  import { createReactNativeApp, createPageConfig } from '@htyf-mp/taro-runtime-rn'
  ${`import AppComponentConfig from '${appComponentPath}.config';`}
  ${importPageConfig}

  const buildConfig = { designWidth: ${buildWidth(designWidth)}, deviceRatio: ${JSON.stringify(deviceRatio)} }
  const config = { taroVersion: ${JSON.stringify(getTaroVersion(projectRoot))},
    appConfig: { ...buildConfig, ...AppComponentConfig, tabBar: ${JSON.stringify(appTabBar)} } }
  ${workers ? workers + '\n  ' : ''}global.__taroAppConfig = config
  // Bind even when app code uses only wx or Metro defers its first Taro import.
  require('@htyf-mp/taro-rn')
  const loadDefault = mod => mod && mod.default !== undefined ? mod.default : mod
  const Component = loadDefault(require('${appComponentPath}'))
  ${tabs.size ? `const CustomTabBar = loadDefault(require('./${sourceDir}/custom-tab-bar/index'))` : ''}
  ${importPageList}
  config['pageList'] = [${routeList.map((page, index) => getPageScreen(page, index, tabs))}]
  const Root = () => createReactNativeApp(Component,config,config.pageList[0].component)
  
  `)

  if (process.env.APP_EXPOSES_OPTIONS) {
    code.push(`
      export default Root();
    `)
  } else {
    code.push(`
      AppRegistry.registerComponent('${appName}', Root)
    `)
  }
  const codeString =  code.join('\n')
  return codeString
}
