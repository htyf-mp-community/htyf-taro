// A compiled WXS file exports a factory, not the module's mutable exports.
type Module = { exports: any }
export type Factory = (module: Module, load: (factory: Factory) => unknown,
  getDate: typeof date, getRegExp: typeof regexp, type: typeof typeName) => void
const date = (...args: any[]) => Reflect.construct(Date, args)
const regexp = (source: string, flags?: string) => new RegExp(source, flags)
const typeName = (value: unknown) => Object.prototype.toString.call(value).slice(8, -1)
type Attributes = Record<string, any>
type Node = {
  id?: string
  names(): string[]
  dataset(): Attributes
  style(value: unknown): void
  classes(names: string[], change: 'add' | 'remove' | 'replace'): void
  trigger(name: string, detail: unknown): void
}
type Invoke = (name: string, args: unknown) => void

export function classNames (value: unknown): string[] {
  if (typeof value === 'string') return value.trim().split(/\s+/).filter(Boolean)
  if (Array.isArray(value)) return value.flatMap(classNames)
  if (value && typeof value === 'object') return Object.keys(value).filter(key => value[key])
  return []
}

function matches (node: Node, selector: string) {
  if (selector === '*') return true
  const parts = selector.match(/[.#][\w\u0080-\uffff-]+/g)
  return parts?.join('') === selector && parts.every(part =>
    part[0] === '#' ? node.id === part.slice(1) : node.names().includes(part.slice(1)))
}

export class ScriptPage {
  private modules = new Map<Factory, Module>()
  private nodes = new Map<Node, ReturnType<ScriptPage['descriptor']>>()
  private frames = new Map<number, Node | undefined>()
  private disposed = false

  constructor (private invoke?: Invoke) {}

  load = (factory: Factory): any => {
    if (this.disposed) throw new Error('WXS page has been unloaded')
    const current = this.modules.get(factory)
    if (current) return current.exports
    if (typeof factory !== 'function') throw new TypeError('Expected a compiled WXS module')
    const item: Module = { exports: {} }
    this.modules.set(factory, item)
    try {
      factory(item, this.load, date, regexp, typeName)
      return item.exports
    } catch (error) {
      this.modules.delete(factory)
      throw error
    }
  }

  private find (selector: string): any[] {
    if (typeof selector !== 'string') return []
    const selectors = selector.split(',').map(x => x.trim())
    return [...this.nodes].filter(([node]) => selectors.some(s => matches(node, s))).map(([, api]) => api)
  }

  descriptor (node?: Node) {
    const state = {}
    const live = () => !this.disposed && (!node || this.nodes.has(node))
    return {
      getState: () => state,
      getDataset: () => live() ? node?.dataset() ?? {} : {},
      selectComponent: (selector: string) => live() ? this.find(selector)[0] ?? null : null,
      selectAllComponents: (selector: string) => live() ? this.find(selector) : [],
      hasClass: (name: string) => !!(live() && node?.names().includes(name)),
      addClass: (name: string) => { if (live()) node?.classes(classNames(name), 'add') },
      removeClass: (name: string) => { if (live()) node?.classes(classNames(name), 'remove') },
      setClass: (name: string) => { if (live()) node?.classes(classNames(name), 'replace') },
      setStyle: (value: unknown) => { if (live()) node?.style(value) },
      callMethod: (name: string, args: unknown) => { if (live()) this.invoke?.(name, args) },
      triggerEvent: (name: string, detail: unknown) => { if (live()) node?.trigger(name, detail) },
      requestAnimationFrame: (fn: (time: number) => void) => {
        if (!live() || typeof fn !== 'function') return
        const id = requestAnimationFrame(time => {
          if (this.frames.delete(id) && live()) fn(time)
        })
        this.frames.set(id, node)
        return id
      }
    }
  }

  readonly owner = this.descriptor()

  register (node: Node, api: ReturnType<ScriptPage['descriptor']>) {
    if (this.disposed) return
    this.nodes.set(node, api)
    return () => {
      this.nodes.delete(node)
      for (const [id, current] of this.frames) {
        if (current === node) {
          cancelAnimationFrame(id)
          this.frames.delete(id)
        }
      }
    }
  }

  dispose () {
    this.disposed = true
    this.invoke = undefined
    for (const id of this.frames.keys()) cancelAnimationFrame(id)
    this.frames.clear()
    this.nodes.clear()
    this.modules.clear()
  }
}
