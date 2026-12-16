import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import type { PluginObj } from '@babel/core'

interface Options {
  sourceRoot: string
  isConfigFile: boolean
}

// Only local React implementations can be mounted by RN. A .wxml sibling
// must have a platform adapter, otherwise requiring its Component() JS as a
// React module would run the wrong entry point.
function localRequest (value: string, filename: string, root: string) {
  if (!/^(\.\.?\/|\/(?!\/))/.test(value) || /\.(wxml|wxs|json)$/.test(value)) return
  const base = dirname(filename)
  const target = value.startsWith('/') ? resolve(root, value.slice(1)) : resolve(base, value)
  const stem = target.replace(/\.[jt]sx?$/, '')
  if (existsSync(stem + '.wxml')) {
    const has = (suffix: string) => ['.tsx', '.jsx', '.js', '.ts'].some(ext => existsSync(stem + suffix + ext))
    if (!has('.htyf') && !has('.rn') && !(has('.ios') && has('.android'))) return
  }
  const request = relative(base, target).split(sep).join('/')
  return request.startsWith('../') ? request : './' + request
}

export function nativeComponents ({ types: t }: typeof import('@babel/core'), options: Options): PluginObj {
  return {
    visitor: {
      Program (path, state) {
        const filename = state.filename
        if (!filename || filename.split(sep).includes('node_modules')) return
        const root = resolve(state.cwd, options.sourceRoot || 'src')
        const local = relative(root, filename)
        if (local.startsWith('..' + sep)) return
        if (options.isConfigFile) {
          path.traverse({
            ObjectProperty (item) {
              const { key, value, computed } = item.node
              const object = item.parentPath
              if (computed || !object.isObjectExpression() || !t.isObjectExpression(value) ||
                !(t.isIdentifier(key, { name: 'usingComponents' }) || t.isStringLiteral(key, { value: 'usingComponents' }))) return
              const placeholders = new Map<string, string>()
              for (const field of object.node.properties) {
                if (!t.isObjectProperty(field) || field.computed || !t.isObjectExpression(field.value)) continue
                if (!t.isIdentifier(field.key, { name: 'componentPlaceholder' }) &&
                    !t.isStringLiteral(field.key, { value: 'componentPlaceholder' })) continue
                for (const row of field.value.properties) {
                  if (!t.isObjectProperty(row) || row.computed || !t.isStringLiteral(row.value)) continue
                  const name = t.isIdentifier(row.key) ? row.key.name : t.isStringLiteral(row.key) ? row.key.value : ''
                  if (name && name !== row.value.value && /^[a-z][\w-]*$/.test(row.value.value)) {
                    placeholders.set(name, row.value.value)
                  }
                }
              }
              const bindings = []
              const asynchronous = []
              for (const prop of value.properties) {
                if (!t.isObjectProperty(prop) || prop.computed || !t.isStringLiteral(prop.value)) continue
                const tag = t.isIdentifier(prop.key) ? prop.key.name : t.isStringLiteral(prop.key) ? prop.key.value : ''
                if (!/^[a-z][\w-]*$/.test(tag)) continue
                const request = localRequest(prop.value.value, filename, root)
                if (!request) continue
                const placeholder = placeholders.get(tag)
                if (placeholder) {
                  const target = relative(root, resolve(dirname(filename), request)).split(sep).join('/')
                  if (target.startsWith('../')) continue
                  // A deterministic, filesystem-safe chunk id also coalesces aliases for the same module.
                  const chunk = 'htyf-lazy-' + createHash('sha256').update(target).digest('hex').slice(0, 16)
                  const source = t.addComment(t.stringLiteral(request), 'leading', ' webpackChunkName: "' + chunk + '" ')
                  const load = t.arrowFunctionExpression([], t.callExpression(t.import(), [source]))
                  asynchronous.push(t.objectProperty(t.stringLiteral(tag), t.objectExpression([
                    t.objectProperty(t.identifier('path'), t.stringLiteral(target)),
                    t.objectProperty(t.identifier('placeholder'), t.stringLiteral(placeholder)),
                    t.objectProperty(t.identifier('load'), load)
                  ])))
                  continue
                }
                const load = t.arrowFunctionExpression([], t.callExpression(t.identifier('require'), [t.stringLiteral(request)]))
                bindings.push(t.objectProperty(t.stringLiteral(tag), load))
              }
              if (asynchronous.length) object.pushContainer('properties',
                t.objectProperty(t.identifier('__htyfAsyncComponents'), t.objectExpression(asynchronous)))
              if (bindings.length) object.pushContainer('properties',
                t.objectProperty(t.identifier('__htyfUsingComponents'), t.objectExpression(bindings)))
            }
          })
          return
        }

        // Lowercase JSX otherwise reaches RN as a host view name. Resolve it
        // using the rendering page, even in JSX imported by multiple pages.
        const id = path.scope.generateUidIdentifier('HtyfNativeComponent')
        let used = false
        path.traverse({
          JSXElement (element) {
            const { openingElement: open, closingElement: close } = element.node
            const original = open.name
            if (!t.isJSXIdentifier(original) || !/^[a-z][\w-]*$/.test(original.name)) return
            used = true
            open.attributes.push(t.jsxAttribute(t.jsxIdentifier('__htyfTag'), t.stringLiteral(original.name)))
            open.name = t.jsxIdentifier(id.name)
            if (close) close.name = t.jsxIdentifier(id.name)
          }
        })
        if (used) path.unshiftContainer('body', t.importDeclaration([
          t.importSpecifier(id, t.identifier('NativeComponent'))
        ], t.stringLiteral('@htyf-mp/taro-components-rn')))
      }
    }
  }
}
