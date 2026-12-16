import { realpathSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import type { NodePath, PluginObj, types as T } from '@babel/core'

type Babel = typeof import('@babel/core')
type Element = NodePath<T.JSXElement>

const libraries = ['@tarojs/components', '@htyf-mp/taro-components-rn']
const builtins = new Set(('module getDate getRegExp Math JSON console Number String Boolean Array Object ' +
  'undefined NaN Infinity isNaN isFinite parseInt parseFloat encodeURI decodeURI encodeURIComponent decodeURIComponent').split(' '))

function attribute (element: Element, name: string) {
  return element.get('openingElement').get('attributes').find(a =>
    a.isJSXAttribute() && a.get('name').isJSXIdentifier({ name }))
}

function literal (element: Element, name: string) {
  const attr = attribute(element, name)
  if (attr?.isJSXAttribute()) {
    const value = attr.get('value')
    if (value.isStringLiteral()) return value.node.value
    if (value.isJSXExpressionContainer()) {
      const expr = value.get('expression')
      if (expr.isStringLiteral()) return expr.node.value
    }
  }
  throw element.buildCodeFrameError('Script requires a static ' + name)
}

function taroTag (element: Element, tag: string) {
  const name = element.get('openingElement').get('name')
  return libraries.some(lib => name.referencesImport(lib, tag))
}

function localModule (source: string, filename: string, root: string, path: NodePath) {
  if (!/^\.{1,2}\/.+\.wxs$/.test(source) || /[\\?!#\0]/.test(source)) {
    throw path.buildCodeFrameError('Use a relative path to a local .wxs file')
  }
  const target = resolve(dirname(filename), source)
  let local: string
  try { local = relative(realpathSync(root), realpathSync(target)) } catch {
    throw path.buildCodeFrameError('Cannot resolve WXS file ' + source)
  }
  if (local.startsWith('..' + sep) || !local.endsWith('.wxs')) {
    throw path.buildCodeFrameError('WXS files must stay inside the source root')
  }
}

// Each .wxs file is a normal dependency in the bundler graph. Only factories
// are cached by the bundler. Their exports and mutable state belong to a page.
function factory (t: Babel['types'], program: NodePath<T.Program>, filename: string, root: string) {
  const load = program.scope.generateUidIdentifier('loadWxs')
  const kind = program.scope.generateUidIdentifier('wxsType')
  program.traverse({
    CallExpression (path) {
      const { callee, arguments: args } = path.node
      if (!t.isIdentifier(callee, { name: 'require' })) return
      if (args.length !== 1 || !t.isStringLiteral(args[0]) || path.scope.getBinding('require')) {
        throw path.buildCodeFrameError('WXS require needs a literal relative .wxs path')
      }
      localModule(args[0].value, filename, root, path)
      path.replaceWith(t.callExpression(load, [path.node]))
      path.skip()
    },
    ReferencedIdentifier (path) {
      const name = path.node.name
      if (!builtins.has(name) && !path.scope.getBinding(name)) {
        throw path.buildCodeFrameError('Unknown WXS identifier ' + name)
      }
    },
    AssignmentExpression (path) {
      const left = path.get('left')
      if (left.isIdentifier() && !path.scope.getBinding(left.node.name)) {
        throw path.buildCodeFrameError('Undeclared WXS variable ' + left.node.name)
      }
    },
    MemberExpression: {
      exit (path) {
        const { object, property, computed } = path.node
        if (computed ? !t.isStringLiteral(property, { value: 'constructor' }) : !t.isIdentifier(property, { name: 'constructor' })) return
        if (t.isExpression(object)) {
          path.replaceWith(t.callExpression(kind, [object]))
          // Its operand was checked on the way in. The helper is a parameter
          // introduced when the factory wrapper is created below.
          path.skip()
        }
      }
    },
    'ImportDeclaration|ExportDeclaration|Import|ThisExpression' (path) {
      throw path.buildCodeFrameError('Unsupported WXS syntax: ' + path.node.type)
    }
  })
  const body = t.blockStatement(program.node.body as T.Statement[])
  const fn = t.functionExpression(null, [t.identifier('module'), load, t.identifier('getDate'), t.identifier('getRegExp'), kind], body)
  program.node.body = [t.expressionStatement(t.assignmentExpression('=',
    t.memberExpression(t.identifier('module'), t.identifier('exports')), fn))]
  program.scope.crawl()
}

function markNode (t: Babel['types'], element: Element, names: string[]) {
  if (!['View', 'Button', 'Text', 'ScrollView', 'Image'].some(tag => taroTag(element, tag))) return
  const events: string[] = []
  for (const attr of element.get('openingElement').get('attributes')) {
    if (!attr.isJSXAttribute()) continue
    const key = attr.get('name')
    if (!key.isJSXIdentifier()) continue
    // The standard stylesheet transform consumes className. Keep the expression
    // for runtime class changes and evaluate it only once.
    if (key.node.name === 'className') key.node.name = '__wxsClass'
    if (!/^on[A-Z]/.test(key.node.name)) continue
    const value = attr.get('value')
    if (!value.isJSXExpressionContainer()) continue
    let ref = value.get('expression')
    while (ref.isMemberExpression()) ref = ref.get('object') as typeof ref
    if (ref.isIdentifier() && names.includes(ref.node.name)) events.push(key.node.name)
  }
  element.node.openingElement.attributes.push(t.jsxAttribute(t.jsxIdentifier('__wxsEvents'), t.stringLiteral(events.join(' '))))
}

export function viewScripts ({ types: t }: Babel, options: { sourceRoot?: string }): PluginObj {
  return {
    visitor: {
      Program (program, state) {
        const filename = state.filename
        if (!filename || filename.split(sep).includes('node_modules')) return
        const root = resolve(state.cwd, options.sourceRoot || 'src')
        if (filename.endsWith('.wxs')) return factory(t, program, filename, root)
        if (!state.file.code.includes('Script')) return
        const styles = program.node.body.filter((item): item is T.ImportDeclaration =>
          t.isImportDeclaration(item) && /\.(s?css|less|sass|styl|stylus|pcss)$/.test(item.source.value))
        const requests = (src: string) => t.callExpression(t.identifier('require'), [t.stringLiteral(src)])
        const groups = new Map<Element, Element[]>()
        program.traverse({
          JSXElement (path) {
            if (!taroTag(path, 'Script')) return
            const parent = path.parentPath
            if (!parent.isJSXElement()) throw path.buildCodeFrameError('Place Script directly inside a compileMode element')
            const mode = attribute(parent, 'compileMode')
            if (!mode || (mode.isJSXAttribute() && t.isJSXExpressionContainer(mode.node.value) &&
              t.isBooleanLiteral(mode.node.value.expression, { value: false }))) {
              throw path.buildCodeFrameError('Script requires compileMode')
            }
            const scripts = groups.get(parent) ?? []
            scripts.push(path)
            groups.set(parent, scripts)
          }
        })
        for (const [parent, scripts] of [...groups].reverse()) {
          const names: string[] = []
          const modules = scripts.map(script => {
            const name = literal(script, 'module')
            const src = literal(script, 'src')
            if (!t.isValidIdentifier(name) || name === 'require' || names.includes(name)) {
              throw script.buildCodeFrameError('Invalid or duplicate Script module: ' + name)
            }
            localModule(src, filename, root, script)
            names.push(name)
            return requests(src)
          })
          const component = scripts[0].node.openingElement.name
          attribute(parent, 'compileMode')!.remove()
          scripts.forEach(item => item.remove())
          markNode(t, parent, names)
          parent.traverse({
            JSXElement (path) {
              if (taroTag(path, 'Script')) return path.skip()
              markNode(t, path, names)
            }
          })
          const wrap = t.jsxOpeningElement(t.cloneNode(component), [
            t.jsxAttribute(t.jsxIdentifier('factories'), t.jsxExpressionContainer(t.arrayExpression(modules))),
            t.jsxAttribute(t.jsxIdentifier('sheets'), t.jsxExpressionContainer(t.arrayExpression(styles.map(s => requests(s.source.value)))))
          ])
          const render = t.arrowFunctionExpression(names.map(n => t.identifier(n)), parent.node)
          parent.replaceWith(t.jsxElement(wrap, t.jsxClosingElement(t.cloneNode(component)), [t.jsxExpressionContainer(render)]))
        }
        if (groups.size) program.scope.crawl()
      }
    }
  }
}
