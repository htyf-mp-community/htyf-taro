    // @ts-ignore
import { injectDefineConfigHeader } from '@tarojs/helper'
import { PLATFORM_TYPE } from '@tarojs/shared'
import { nativeComponents } from './nativeComponents'
import { viewScripts } from './viewScripts'

import type { IProjectConfig } from '@tarojs/taro/types/compile'
import type { PluginObj } from '@babel/core'

// React consumes JSX key before a component sees its props. Keep React's
// reconciliation key and forward legacy literal keys from Taro's examples.
export function shareElementKey ({ types: t }: typeof import('@babel/core')): PluginObj {
  return {
    visitor: {
      JSXOpeningElement (path) {
        const name = path.get('name')
        if (!name.isJSXIdentifier() || !['@tarojs/components', '@htyf-mp/taro-components-rn']
          .some(source => name.referencesImport(source, 'ShareElement'))) return
        const attrs = path.node.attributes
        if (attrs.some(item => t.isJSXAttribute(item) && item.name.name === 'mapkey')) return
        const key = attrs.find(item => t.isJSXAttribute(item) && item.name.name === 'key')
        if (!t.isJSXAttribute(key) || !key.value) return
        // Never run a key expression with possible side effects twice.
        const value = t.isJSXExpressionContainer(key.value) ? key.value.expression : key.value
        if (!t.isStringLiteral(value) && !t.isIdentifier(value)) return
        attrs.unshift(t.jsxAttribute(t.jsxIdentifier('mapkey'), t.cloneNode(key.value)))
      }
    }
  }
}

function parseDefineConst (defineConstants: Record<string, string>) {
  const result = {}
  for (const [key, value] of Object.entries(defineConstants)) {
    try {
    // @ts-ignore
      result[key] = JSON.parse(value)
    } catch (e) {
      console.error('defineConstants error: ', e)
    // @ts-ignore
      result[key] = ''
    }
  }
  return result
}

function getEnv (config: IProjectConfig) {
  const envConst: Record<string, string> = {}

  if (config.env) {
    for (const [key, value] of Object.entries(config.env)) {
      try {
        envConst[`process.env.${key}`] = JSON.parse(value)
      } catch {
        console.error('env环境配置有误' + value)
      }
    }
  }

  // 业务按红糖目标编译，渲染器和样式转换仍然使用 RN 语义。
  return {
    ...envConst,
    'process.env.TARO_ENV': 'htyf',
    'process.env.TARO_PLATFORM': PLATFORM_TYPE.RN,
    'process.env.NODE_ENV': envConst['process.env.NODE_ENV'] || process.env.NODE_ENV || 'production'
  }
}

function getDefineConstants (config: IProjectConfig) {
  const env = getEnv(config)
  const constantsToParse = { ...config.defineConstants, ...config.htyf?.defineConstants }

  return {
    ...parseDefineConst(constantsToParse),
    ...env
  }
}

export function getBabelConfig (config: IProjectConfig, isConfigFile = false) {
  const rnConfig = config?.htyf || {}
  const plugins: any[] = [shareElementKey, [viewScripts, { sourceRoot: config.sourceRoot }],
    [nativeComponents, { sourceRoot: config.sourceRoot, isConfigFile }]]
  const { enableMultipleClassName = false, enableMergeStyle = false } = rnConfig
  plugins.push([
    'babel-plugin-transform-react-jsx-to-rn-stylesheet',
    { enableCSSModule: rnConfig.postcss?.cssModules?.enable, enableMultipleClassName },
  ])
  if (enableMergeStyle) {
    plugins.push(['babel-plugin-jsx-attributes-array-to-object', { attributes: ['style'] }])
  }
  const defineConstants = getDefineConstants(config)
  plugins.push(['babel-plugin-global-define', defineConstants])
  if (isConfigFile) {
    plugins.push(injectDefineConfigHeader)
  }
  return {
    plugins: plugins,
  }
}
