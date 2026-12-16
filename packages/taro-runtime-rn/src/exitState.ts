import { Current } from './current'
import type { AppInstance, PageInstance } from './instance'
import type { RNAppConfig } from './types/index'

type Snapshot = { path: string, query: Record<string, unknown>, expireTimeStamp: number, data?: unknown }
type Port = {
  take(): Snapshot | undefined
  save(value?: Snapshot): void
  onClose(fn: () => void): () => void
}
type Entry = { initPath: string, initParams: Record<string, unknown>, restoreLatest?: boolean }
const pathOf = (s: string) => s.replace(/^\//, '')
const sessions = new WeakMap<AppInstance, { save(): void, pending?: Snapshot }>()

// Never attach private exit data to navigation params, deep links or launch options.
export function consumeExitState (path: string) {
  const session = Current.app && sessions.get(Current.app)
  if (session?.pending?.path !== path) return
  const { data } = session.pending
  session.pending = undefined
  return data
}

export function saveExitState () {
  if (Current.app) sessions.get(Current.app)?.save()
}

export function prepareExitState (app: AppInstance, config: RNAppConfig, initial: Entry, direct: boolean) {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramExitState?: Port } })
    .__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const tabs = new Set(config.appConfig.tabBar?.list?.map(tab => pathOf(tab.pagePath)))
  const pages = new Set(config.pageList
    .filter(page => page.component?.restartStrategy === 'homePageAndLatestPage')
    .map(page => pathOf(page.pagePath)).filter(path => !tabs.has(path)))
  const port = client?.miniProgramExitState
  let pending: Snapshot | undefined
  if (port && pages.size) {
    const saved = port.take()
    if (!direct && !initial.initPath && !Object.keys(initial.initParams).length && saved &&
        saved.expireTimeStamp > Date.now() && pages.has(saved.path)) {
      pending = saved
      initial.initPath = saved.path
      initial.initParams = saved.query
      initial.restoreLatest = true
    }
  }
  const session = { pending, save }
  sessions.set(app, session)
  function save () {
    if (Current.app !== app || sessions.get(app) !== session) return
    const page: PageInstance | null = Current.page
    if (!page) return
    // Notify the current page even when the default strategy goes to the home page.
    try {
      const answer = page.onSaveExitState?.()
      if (!port || !pages.size) return
      if (!pages.has(page.route)) return port.save()
      if (answer !== undefined && (!answer || typeof answer !== 'object' || 'then' in answer)) return port.save()
      port.save({
        path: page.route, query: page.options, data: answer?.data,
        expireTimeStamp: answer?.expireTimeStamp ?? Date.now() + 86400000
      })
    } catch { port?.save() }
  }
  const release = port?.onClose(save)
  return () => {
    save()
    release?.()
    if (sessions.get(app) === session) sessions.delete(app)
  }
}
