import { copyFileSync, constants, mkdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { previewDev, previewProd } from '@htyf-mp/taro-rn-supporter'

import buildComponent from './config/build-component'

function confirmFiles (appPath: string) {
  for (const file of ['metro.config.js', 'index.js']) {
    try {
      copyFileSync(join(__dirname, '..', 'templates', file), join(appPath, file), constants.COPYFILE_EXCL)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
}

export default async function build (appPath: string, config: any, onSpawnRunOk: (code: number) => void): Promise<any> {
  if (config.isBuildNativeComp) return buildComponent(appPath, config)

  const { isWatch, deviceType, remote, output = {} } = config
  const action = isWatch ? 'start' : 'bundle'
  const args = [action]
  const platformOutput = (suffix: string) => output[deviceType + suffix]
  const outputDir = resolve(appPath, config.outputRoot || 'dist')
  const bundleOutput = resolve(appPath, config.bundleOutput || platformOutput('') || join(outputDir, 'index.bundle'))
  const assetsDest = resolve(appPath, config.assetsDest || platformOutput('AssetsDest') || outputDir)
  const env = {
    ...process.env,
    NODE_ENV: isWatch ? 'development' : 'production',
    TARO_ENV: 'htyf',
    APP_ALIAS_OPTIONS: encodeURI(JSON.stringify(config.alias || {})),
    APP_EXPOSES_OPTIONS: remote ? JSON.stringify(remote) : '',
    APP_ROOT_INDEX_PATH: remote ? join(appPath, 'index.js') : '',
    ...(remote && { APP_ID: remote.appid, APP_VERSION: remote.version }),
    ...(config.publicPath && { PUBLIC_PATH: config.publicPath }),
  }

  try {
    confirmFiles(appPath)
    if (config.resetCache) args.push('--reset-cache')
    if (isWatch) {
      if (config.port) args.push('--port', String(config.port))
    } else {
      mkdirSync(dirname(bundleOutput), { recursive: true })
      mkdirSync(assetsDest, { recursive: true })
      if (!remote) args.push('--entry-file', 'index.js')
      args.push('--platform', deviceType, '--dev', 'false',
        '--bundle-output', bundleOutput, '--assets-dest', assetsDest)
      const sourcemap = config.sourcemapOutput || platformOutput('SourcemapOutput')
      const sourceMapUrl = config.sourceMapUrl || platformOutput('SourceMapUrl')
      const sourceRoot = config.sourcemapSourcesRoot || platformOutput('SourcemapSourcesRoot')
      if (sourcemap) args.push('--sourcemap-output', sourcemap)
      if (sourceMapUrl) args.push('--sourcemap-use-absolute-path', sourceMapUrl)
      if (sourceRoot) args.push('--sourcemap-sources-root', sourceRoot)
    }

    // 使用项目安装的 CLI，避免 npx 下载其它版本或 shell 拆分含空格的路径。
    const cli = require.resolve('@react-native-community/cli/build/bin.js', { paths: [appPath] })
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [cli, ...args], { cwd: appPath, stdio: 'inherit', env })
      child.once('error', reject)
      child.once('close', (code, signal) => {
        if (code === 0) resolve()
        else reject(new Error(`React Native ${action} 构建失败: ${signal || code}`))
      })
      if (isWatch && config.qr) previewDev({ port: parseInt(config.port) || 8081 })
    })

    if (!isWatch && !remote) {
      const stat = statSync(bundleOutput, { throwIfNoEntry: false })
      if (!stat?.isFile() || !stat.size) throw new Error(`HTYF 原生 JS bundle 缺失或为空: ${bundleOutput}`)
      if (config.qr) previewProd({ out: bundleOutput, platform: deviceType, assetsDest })
    }
    onSpawnRunOk?.(0)
  } catch (error) {
    await config.onBuildFinish?.({ error, isWatch })
    throw error
  }
  await config.onBuildFinish?.({ error: null, isWatch })
}
