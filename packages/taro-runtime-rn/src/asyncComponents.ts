import { appErrors } from './appErrors'
import type { QueryScope } from '@htyf-mp/taro-components-rn'

export type Deferred = {
  path: string
  placeholder: string
  load(): Promise<unknown>
}
type Registrations = {
  __htyfUsingComponents?: Record<string, () => any>
  __htyfAsyncComponents?: Record<string, Deferred>
}
type Group = { root: string }
type App = Registrations & { subPackages?: Group[], subpackages?: Group[] }
type Source = {
  current?: unknown
  start(): Promise<unknown>
}

// Component aliases and simultaneous page mounts share a single request,
// but loaders and listeners never cross the owning mini-program session.
const resources = new WeakMap<ReturnType<typeof appErrors>, Map<string, Source>>()

function resource (definition: Deferred, root: string) {
  const owner = appErrors()
  let cache = resources.get(owner)
  if (!cache) resources.set(owner, cache = new Map())
  const existing = cache.get(definition.path)
  if (existing) return existing
  let pending: Promise<unknown> | undefined
  const source: Source = {
    start () {
      if (pending) return pending
      const request = Promise.resolve().then(() => definition.load())
      pending = request
      if (root) owner.trackSubpackage?.(root, request)
      void request.then(module => { source.current = module }, error => {
        pending = undefined
        if (!root) owner.reportError(error)
      })
      return request
    }
  }
  cache.set(definition.path, source)
  return source
}

export function bindComponents (scope: QueryScope, app: App, page: Registrations) {
  const sync = new Map(Object.entries({ ...app.__htyfUsingComponents, ...page.__htyfUsingComponents }))
  const deferred = { ...app.__htyfAsyncComponents, ...page.__htyfAsyncComponents }
  const groups = (app.subPackages ?? app.subpackages ?? []).map(group => group.root.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean).sort((a, b) => b.length - a.length)
  for (const [tag, definition] of Object.entries(deferred)) {
    if (page.__htyfUsingComponents && Object.prototype.hasOwnProperty.call(page.__htyfUsingComponents, tag)) continue
    sync.delete(tag)
    const root = groups.find(name => definition.path.startsWith(name + '/')) ?? ''
    const source = resource(definition, root)
    scope.asyncComponents ??= new Map()
    scope.asyncComponents.set(tag, { source, placeholder: definition.placeholder })
  }
  if (sync.size) scope.nativeComponents = sync
}
