import { dirname } from 'node:path'
import { getBabelConfig } from './babel'

import type { IProjectConfig } from '@tarojs/taro/types/compile'

interface WebpackLoader {
  loader: string
  options?: Record<string, unknown>
}

interface WebpackResolveData {
  createData?: {
    resource?: string
    loaders?: WebpackLoader[]
  }
}

interface WebpackCompiler {
  hooks: {
    thisCompilation: {
      tap(name: string, fn: (compilation: {
        runtimeTemplate: { globalObject: string }
        hooks: {
          afterChunks: {
            tap(name: string, callback: (chunks: Iterable<{ name?: string, preventIntegration: boolean }>) => void): void
          }
        }
      }) => void): void
    }
    normalModuleFactory: {
      tap: (
        name: string,
        handler: (normalModuleFactory: {
          hooks: {
            afterResolve: {
              tap: (
                name: string,
                handler: (resolveData: WebpackResolveData) => void
              ) => void
            }
          }
        }) => void
      ) => void
    }
  }
}

const PLUGIN_NAME = 'TaroWebpackPlugin'
const TRANSFORM_REGEXP = /\.(?:[cm]?[jt]sx?|wxs|css|scss|sass|less|styl|stylus|pcss)$/
const BABEL_LOADER_REGEXP = /[\\/]babel-loader[\\/]/

// Installed projects keep their webpack.config.mjs on upgrades. Without a
// matching rule webpack treats WXS as ordinary JS and shares module state.
export function resolveScriptLoader (resource: string, loaders: WebpackLoader[]) {
  let babel = loaders.find(item => BABEL_LOADER_REGEXP.test(item.loader))
  if (!babel && resource.endsWith('.wxs')) {
    babel = { loader: require.resolve('babel-loader', { paths: [dirname(resource)] }) }
    loaders.unshift(babel)
  }
  return babel
}

/**
 * 将 Taro RN transformer loader 注入 Webpack 模块构建流程。
 */
export class TaroWebpackPlugin {
  private readonly config: IProjectConfig
  private readonly loaderPath = require.resolve('./webpackLoader')
  private readonly platform: string

  constructor ({ config, platform }: { config: IProjectConfig, platform: string }) {
    this.config = config
    this.platform = platform
  }

  apply (compiler: WebpackCompiler) {
    // Installed HTYF projects use LimitChunkCountPlugin(maxChunks: 1).
    // Keep only explicit placeholder imports separate from the federation entry.
    compiler.hooks.thisCompilation.tap(PLUGIN_NAME, compilation => {
      compilation.hooks.afterChunks.tap(PLUGIN_NAME, chunks => {
        for (const chunk of chunks) {
          if (!chunk.name || !/^htyf-lazy-[a-f0-9]{16}$/.test(chunk.name)) continue
          chunk.preventIntegration = true
          // Re.Pack shares self across apps. Both the bootstrap and the JSONP
          // chunk must register on the globalThis provided by sandboxScriptWrap.
          compilation.runtimeTemplate.globalObject = 'globalThis'
        }
      })
    })
    compiler.hooks.normalModuleFactory.tap(PLUGIN_NAME, normalModuleFactory => {
      normalModuleFactory.hooks.afterResolve.tap(PLUGIN_NAME, resolveData => {
        const createData = resolveData.createData
        const resource = createData?.resource
        const loaders = createData?.loaders

        if (resource?.endsWith('/entry-file.js?htyf-workers') && loaders) {
          // Replace app transforms. The worker loader emits a standalone data module.
          loaders.splice(0, loaders.length, { loader: this.loaderPath, options: { platform: this.platform } })
          return
        }
        if (!resource || !loaders || !TRANSFORM_REGEXP.test(resource)) {
          return
        }
        if (loaders.some(item => item.loader === this.loaderPath)) {
          return
        }

        const babelLoader = resolveScriptLoader(resource, loaders)
        if (babelLoader && /\.(?:[cm]?[jt]sx?|wxs)$/.test(resource)) {
          const babelOptions = babelLoader.options || {}
          const babelPlugins = Array.isArray(babelOptions.plugins)
            ? babelOptions.plugins
            : []
          const configFile = /\.config\.(t|j)sx?$/.test(resource)
          const { plugins } = getBabelConfig(this.config, configFile)
          babelLoader.options = {
            ...babelOptions,
            // RN's production preset strips Webpack's dynamic import annotations.
            ...(configFile || resource.endsWith('/entry-file.js') ? { comments: true } : {}),
            plugins: [...babelPlugins, ...plugins]
          }
        }

        if (resource.endsWith('.wxs')) return
        // Webpack loader 从后向前执行，放在末尾可确保先进行 Taro 转换。
        loaders.push({
          loader: this.loaderPath,
          options: { platform: this.platform }
        })
      })
    })
  }
}
