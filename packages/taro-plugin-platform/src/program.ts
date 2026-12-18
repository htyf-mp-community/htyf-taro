import * as fs from 'node:fs'
import { createRequire } from 'node:module'
import * as path from 'node:path'
import inquirer from 'inquirer'

import { chalk } from '@tarojs/helper'

import { printDevelopmentTip } from './util'
import { syncDepsShell } from './sync-deps'

import type { IPluginContext } from '@tarojs/service'
import { getAppExposesOptions, mpBuildShell } from './htyf-build'

function bumpPatchVersion (version: string): string {
  const parts = String(version || '0.0.0').split('.')
  const lastIndex = parts.length - 1
  const last = parseInt(parts[lastIndex], 10)
  parts[lastIndex] = String(Number.isNaN(last) ? 1 : last + 1)
  return parts.join('.')
}

async function promptAndBumpAppVersion (appPath: string) {
  const packageJsonPath = path.join(appPath, 'package.json')
  const packageInfo = JSON.parse(fs.readFileSync(packageJsonPath, {
    encoding: 'utf8'
  }))
  const currentVersion = packageInfo.version || '0.0.0'
  const nextVersion = bumpPatchVersion(currentVersion)

  const { version } = await inquirer.prompt([
    {
      type: 'input',
      name: 'version',
      message: `当前版本为 ${currentVersion}，请确认构建版本号：`,
      default: nextVersion,
      validate: (input: string) => {
        if (!/^\d+(\.\d+)*$/.test(String(input).trim())) {
          return '请输入合法的版本号，例如 1.0.1'
        }
        return true
      }
    }
  ])

  const confirmedVersion = String(version).trim()
  packageInfo.version = confirmedVersion
  fs.writeFileSync(packageJsonPath, `${JSON.stringify(packageInfo, null, 2)}\n`, 'utf8')
  console.log(chalk.green(`版本号已更新: ${currentVersion} -> ${confirmedVersion}`))
}

export default (ctx: IPluginContext) => {
  ctx.registerPlatform({
    name: 'htyf',
    useConfigName: 'htyf',
    async fn ({ config }) {
      const { appPath, nodeModulesPath } = ctx.paths
      const { deviceType = 'ios', port, resetCache, publicPath, bundleOutput, sourcemapOutput,
        sourceMapUrl, sourcemapSourcesRoot, assetsDest, qr, args } = ctx.runOpts.options
      const mode = process.env.HTYF_BUILD_MODE
      const native = mode === 'native'
      const unattended = native || mode === 'mp' || args?.['non-interactive'] === true
      if (mode && mode !== 'native' && mode !== 'mp') throw new Error(`未知 HTYF_BUILD_MODE: ${mode}`)
      if (unattended && config.isWatch) throw new Error('非交互打包不能同时使用 --watch')
      if (!['ios', 'android', 'both'].includes(deviceType)) throw new Error('HTYF --platform 仅支持 ios、android 或 both')
      printDevelopmentTip('htyf', appPath)

      const { index: action } = unattended ? { index: 'build' } : await inquirer.prompt([{
        type: 'rawlist',
        name: 'index',
        message: '请选择你想要执行的操作：',
        choices: [
          { name: '红糖小程序 - 本地开发', value: 'dev' },
          { name: '红糖小程序 - 真机调试', value: 'debug' },
          { name: '红糖小程序 - 打包小程序', value: 'build' },
          { name: '同步依赖版本', value: 'sync' },
          { name: '👋 退出', value: 'quit' },
        ],
      }])

      if (action === 'quit') return
      if (action === 'sync') return syncDepsShell(appPath)
      const remote = !native && action !== 'dev' && !config.isBuildNativeComp
      if (deviceType === 'both' && (!remote || action !== 'build')) {
        throw new Error('--platform both 仅用于红糖小程序发布打包')
      }
      if (remote && (bundleOutput || assetsDest)) {
        throw new Error('--bundle-output 和 --assets-dest 只能用于 HTYF_BUILD_MODE=native')
      }

      const pkg = JSON.parse(fs.readFileSync(path.join(appPath, 'package.json'), 'utf8'))
      const deps = { ...pkg.dependencies, ...pkg.devDependencies }
      const missing = ['react', 'react-native', '@htyf-mp/taro-rn', '@htyf-mp/taro-rn-runner',
        '@htyf-mp/taro-rn-supporter', '@react-native-community/cli', '@callstack/repack'].filter(name => !deps[name])
      if (missing.length) throw new Error(`请按 HTYF Taro 模板安装依赖: ${missing.join(', ')}`)
      for (const file of ['webpack.config.mjs', ...(remote ? ['htyf.config.json'] : [])]) {
        const target = path.join(appPath, file)
        if (fs.existsSync(target)) continue
        if (unattended) throw new Error(`缺少构建配置: ${target}`)
        fs.copyFileSync(path.join(__dirname, '..', file), target)
        if (file === 'htyf.config.json') throw new Error('已生成 htyf.config.json，请填写应用信息后重新打包')
      }
      let selected = deviceType
      if (!unattended && remote && action === 'build' && !ctx.runOpts.options.deviceType) {
        const { platform } = await inquirer.prompt([{
          type: 'rawlist',
          name: 'platform',
          message: '选择发布平台（按平台保存到 dist_htyf_releases）',
          choices: ['ios', 'android', { name: 'iOS + Android', value: 'both' }, { name: '取消', value: 'cancel' }],
        }])
        if (platform === 'cancel') return
        selected = platform
      }
      if (!unattended && remote) await promptAndBumpAppVersion(appPath)
      const runner = createRequire(path.join(appPath, 'package.json'))('@htyf-mp/taro-rn-runner')
      const options = {
        ...config,
        nodeModulesPath, deviceType, port, qr, resetCache, publicPath, bundleOutput,
        sourcemapOutput, sourceMapUrl, sourcemapSourcesRoot, assetsDest,
        buildAdapter: config.platform,
        entry: config.entry || 'app',
        isWatch: action === 'dev',
      }
      if (!remote) return runner(appPath, options, () => {})

      const platforms = selected === 'both' ? ['ios', 'android'] : [selected]
      for (const platform of platforms) {
        // 独立于 H5、微信和原生 bundle。即使子进程错误地返回 0，也不能拾取旧容器。
        const staging = fs.mkdtempSync(path.join(appPath, '.htyf-build-'))
        try {
          const exposes = await getAppExposesOptions(appPath, staging, action === 'debug')
          await runner(appPath, {
            ...options,
            deviceType: platform,
            bundleOutput: path.join(staging, 'index.bundle'),
            assetsDest: staging,
            remote: exposes.APP_EXPOSES_OPTIONS,
          }, () => {})
          await mpBuildShell(appPath, action === 'debug' ? 'debug' : 'build', staging, platform)
        } finally {
          fs.rmSync(staging, { recursive: true, force: true })
        }
      }
    }
  })
}
