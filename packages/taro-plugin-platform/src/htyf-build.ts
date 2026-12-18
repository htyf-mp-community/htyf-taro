import * as fs from 'node:fs'
import * as path from 'node:path'
import * as fse from 'fs-extra'
import { server as createServer } from 'superstatic'
import QRCode from 'qrcode'
import AdmZip from 'adm-zip'
import portfinder from 'portfinder'
import si from 'systeminformation'

function readAppInfo(workspaceRoot: string) {
  const { version } = fse.readJsonSync(path.join(workspaceRoot, 'package.json'))
  const { appid, name, assetsHost, platformZip, envVersion, extConfig } = fse.readJsonSync(path.join(workspaceRoot, 'htyf.config.json'))
  if (typeof name !== 'string' || !name.trim() || typeof appid !== 'string' || !/^[\w-]+$/.test(appid)) {
    throw new Error('请检查 htyf.config.json 的 name 和 appid（仅字母、数字、下划线、短横线）')
  }
  if (typeof version !== 'string' || !/^\d+(\.\d+)*$/.test(version)) {
    throw new Error('请检查 package.json 的 version，例如 1.0.1')
  }
  if (envVersion !== undefined && !['develop', 'trial', 'release'].includes(envVersion)) {
    throw new Error('htyf.config.json 的 envVersion 应为 develop、trial 或 release')
  }
  if (extConfig !== undefined && (!extConfig || typeof extConfig !== 'object' || Array.isArray(extConfig))) {
    throw new Error('htyf.config.json 的 extConfig 应为公开的 JSON 对象')
  }
  return { name, appid, version, assetsHost, platformZip: platformZip === true, envVersion, extConfig }
}

function getAssetsHost(value: string): string {
  const url = URL.canParse(value) ? new URL(value) : null
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.search || url.hash || url.username || url.password) {
    throw new Error('htyf.config.json 的 assetsHost 应为 HTTP(S) 资源目录地址')
  }
  return url.href.replace(/\/+$/, '')
}

function checkFile(directory: string, name: string) {
  const file = path.join(directory, name)
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || !stat.size) throw new Error(`HTYF 构建产物缺失或为空: ${file}`)
  return file
}

// 宿主使用容器名加载 ./App。普通 RN index.bundle 无法替代联邦入口。
function validateRemote(directory: string, scriptId: string) {
  const filename = `${scriptId}.bundle`
  const entry = checkFile(directory, filename)
  const manifest = fse.readJsonSync(checkFile(directory, 'manifest.json'))
  if (!manifest?.packages || typeof manifest.packages !== 'object' || Array.isArray(manifest.packages)) {
    throw new Error('manifest.json 缺少原生依赖清单 packages')
  }
  const mf = fse.readJsonSync(checkFile(directory, 'mf-manifest.json'))
  const app = mf.exposes?.find(item => (item.path || item.name) === './App' || (item.path || item.name) === 'App')
  if (mf.name !== scriptId || mf.metaData?.globalName !== scriptId || mf.metaData?.remoteEntry?.name !== filename || !app) {
    throw new Error(`mf-manifest.json 必须包含 ${filename} 和 App 导出`)
  }
  for (const chunk of [...(app.assets?.js?.sync || []), ...(app.assets?.js?.async || [])]) {
    checkFile(directory, chunk)
  }
  // Federation may omit the nested import() of an async usingComponents entry.
  const imports = /\.e\(\s*(?:\/\*[^*]*\*+\/\s*)?["'](htyf-lazy-[a-f0-9]{16})["']\s*\)/g
  const code = fs.readFileSync(entry, 'utf8')
  for (const [, id] of code.matchAll(imports)) {
    checkFile(directory, id + '.chunk.bundle')
  }
}

// Commit from this build's private staging directory, never from the shared latest output.
function publishRelease(root: string, platform: string, staging: string, latest: string) {
  const releases = path.join(root, 'dist_htyf_releases')
  const target = path.join(releases, platform)
  const lock = path.join(releases, '.building')
  fs.mkdirSync(releases, { recursive: true })
  if (!fs.lstatSync(releases).isDirectory()) throw new Error('发布目录无效: ' + releases)
  fs.mkdirSync(lock)
  try {
    fs.mkdirSync(target, { recursive: true })
    if (!fs.lstatSync(target).isDirectory()) throw new Error('发布目录无效: ' + target)
    const files = ['app.json', 'manifest.json', 'dist.dgz', 'qrcode.png']
    for (const name of files) {
      const dest = path.join(target, name)
      const old = fs.lstatSync(dest, { throwIfNoEntry: false })
      if (old && !old.isFile()) throw new Error('发布文件无效: ' + dest)
      fs.copyFileSync(checkFile(staging, name), path.join(lock, name))
    }
    // Keep unrelated files and restore the previous release on a failed replacement.
    const backups = path.join(lock, 'previous')
    fs.mkdirSync(backups)
    const updated: string[] = []
    try {
      for (const name of files) {
        const dest = path.join(target, name)
        if (fs.existsSync(dest)) fs.renameSync(dest, path.join(backups, name))
        updated.push(name)
        fs.renameSync(path.join(lock, name), dest)
      }
      if (fs.existsSync(latest)) fs.renameSync(latest, path.join(backups, 'dist_htyf'))
      fs.renameSync(staging, latest)
    } catch (error) {
      const previous = path.join(backups, 'dist_htyf')
      if (fs.existsSync(previous)) fs.renameSync(previous, latest)
      for (const name of updated) {
        const dest = path.join(target, name)
        const backup = path.join(backups, name)
        fs.rmSync(dest, { force: true })
        if (fs.existsSync(backup)) fs.renameSync(backup, dest)
      }
      throw error
    }
  } finally {
    fse.removeSync(lock)
  }
  return target
}

export async function mpBuildShell(workspaceRoot: string, mode: 'debug' | 'build', inputPath = path.join(workspaceRoot, 'dist'), platform = 'ios') {
  if (!['ios', 'android'].includes(platform)) throw new Error('无效发布平台: ' + platform)
  const { name, appid, version, assetsHost, platformZip, envVersion, extConfig } = readAppInfo(workspaceRoot)
  const scriptId = getMiniAppScriptId(appid, version)
  validateRemote(inputPath, scriptId)

  const debug = mode === 'debug'
  const loopback = debug && process.env.HTYF_DEBUG_LOOPBACK === '1'
  const host = loopback ? '127.0.0.1' : debug ? (await validateNetworkConfig())?.host : undefined
  if (debug && !host) throw new Error('真机调试无法获取本机 IPv4 地址')
  const port = debug ? await portfinder.getPortPromise() : undefined
  const baseUrl = debug ? `http://${host}:${port}` : getAssetsHost(assetsHost)
  const appJson = {
    rotate: 'portrait',
    type: 'app',
    engines: '2.0.0',
    name,
    appid,
    version,
    envVersion: debug ? 'develop' : envVersion ?? 'release',
    ...(extConfig ? { extConfig } : {}),
    appUrlConfig: `${baseUrl}/app.json`,
    // 发布目录可放置双端包，由宿主替换平台名。调试服务只托管本次构建的文件。
    zipUrl: `${baseUrl}/${platformZip && !debug ? 'dist.[PLATFORM].dgz' : 'dist.dgz'}`
  }

  // 先完成压缩和二维码生成，再替换上次成功的输出。
  let outputPath = path.join(workspaceRoot, 'dist_htyf')
  const staging = await fs.promises.mkdtemp(path.join(workspaceRoot, '.htyf-output-'))
  const shareUrl = `https://mp.dagouzhi.com/share?data=${encodeURIComponent(JSON.stringify(appJson))}`
  try {
    await fse.writeJson(path.join(inputPath, 'app.json'), appJson, { spaces: 2 })
    for (const name of ['app.json', 'manifest.json']) {
      await fse.copyFile(path.join(inputPath, name), path.join(staging, name))
    }
    await handleZip(inputPath, path.join(staging, 'dist.dgz'))
    await QRCode.toFile(path.join(staging, 'qrcode.png'), shareUrl, { scale: 6, margin: 4 })
    if (debug || process.env.HTYF_CLI_ARCHIVE === platform) {
      await fse.move(staging, outputPath, { overwrite: true })
    } else {
      outputPath = publishRelease(workspaceRoot, platform, staging, outputPath)
    }
  } finally {
    await fse.remove(staging)
  }

  const zipPath = path.join(outputPath, 'dist.dgz')
  console.log(`压缩包已创建: ${zipPath}`)
  if (debug) {
    const server = createServer({ port, hostname: host, cwd: outputPath })
    await new Promise<void>((resolve, reject) => {
      server.listen(() => {
        if (loopback) console.log(`Android 设备端口转发命令  adb reverse tcp:${port} tcp:${port}`)
        console.log(`调试服务器已启动: ${baseUrl}，按 Ctrl+C 停止`)
        resolve()
      }).once('error', reject)
    })
  }
  console.log(`分享二维码已生成: ${path.join(outputPath, 'qrcode.png')}`)
  console.log(`分享链接: ${shareUrl}`)
  await printQrcode(shareUrl)
  return zipPath
}

export async function getAppExposesOptions(workspaceRoot: string, outputPath = path.join(workspaceRoot, 'dist'), debug = false) {
  const { version, appid, assetsHost } = readAppInfo(workspaceRoot)
  if (!debug) getAssetsHost(assetsHost)
  const scriptName = getMiniAppScriptId(appid, version)
  return {
    APP_EXPOSES_OPTIONS: {
      name: scriptName,
      filename: `${scriptName}.bundle`,
      exposes: { './App': '@htyf-mp/taro-rn-supporter/entry-file.js' },
      outputPath,
      extraChunksPath: outputPath,
      manifest: path.join(outputPath, 'manifest.json'),
      appid,
      version,
    },
  }
}

export async function handleZip(inputPath: string, outputPath: string) {
  const archive = new AdmZip()
  await archive.addLocalFolderPromise(inputPath, {
    filter: (name: string) => !name.endsWith('.map')
  })
  if (!archive.getEntry('app.json') || !archive.getEntries().some(entry => entry.entryName.endsWith('.bundle') && entry.header.size)) {
    throw new Error('HTYF 压缩包缺少 app.json 或 bundle')
  }
  await archive.writeZipPromise(outputPath)
  return outputPath
}

/**
 * 获取小程序脚本ID
 * @param {string} appid - 应用ID
 * @param {string} version - 版本号
 * @returns {string} 脚本ID
 */
export function getMiniAppScriptId(appid: string, version: string) {
  return `${appid}_v${version.replace(/\./g, '_')}`
}

/**
 * 打印二维码
 * @param {string} url - 二维码URL
 */
export async function printQrcode(url: string) {
  try {
    const terminalStr = await QRCode.toString(url, { type: 'terminal', small: true })
    console.log(terminalStr)
  } catch (error) {
    console.error(`生成二维码失败: ${error}`)
  }
}


export async function validateNetworkConfig() {
  try {
    const networkInfo = await si.networkInterfaces()
    const defaultNet = networkInfo?.find(i => i.default)

    if (!defaultNet || !defaultNet.ip4) {
      return { isValid: false, error: '无法获取网络配置' }
    }

    return {
      isValid: true,
      host: defaultNet.ip4,
      interface: defaultNet.iface
    }
  } catch (error) {
    console.error(error)
  }
}
