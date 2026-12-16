import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAppErrors, offLazyLoadError, onLazyLoadError } from '../src/appErrors'
import { bindComponents } from '../src/asyncComponents'
import type { QueryScope } from '@htyf-mp/taro-components-rn'

let owner: ReturnType<typeof createAppErrors>
function bind (load: () => Promise<unknown>, path = 'catalog/cards/item') {
  const scope = {} as QueryScope
  const descriptor = { path, placeholder: 'loading', load }
  const override = () => 'page'
  bindComponents(scope, {
    subPackages: [{ root: 'catalog' }, { root: '/catalog/cards/' }],
    __htyfUsingComponents: { card: () => 'app' },
    __htyfAsyncComponents: { item: descriptor, badge: descriptor }
  }, {
    __htyfUsingComponents: { item: override },
    __htyfAsyncComponents: { card: descriptor }
  })
  expect(scope.nativeComponents?.get('item')).toBe(override)
  expect(scope.nativeComponents?.has('card')).toBe(false)
  expect(scope.asyncComponents?.has('item')).toBe(false)
  const card = scope.asyncComponents!.get('card')!
  expect(card.source).toBe(scope.asyncComponents!.get('badge')!.source)
  expect(card.placeholder).toBe('loading')
  return card.source
}
beforeEach(() => {
  vi.useFakeTimers()
  owner = createAppErrors()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { miniProgramErrors: owner })
})
afterEach(() => {
  owner.dispose()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('coalesces aliases and page mounts, sends a single timeout at 5000ms and still accepts a late module', async () => {
  let finish!: (value: unknown) => void
  const loader = vi.fn(() => new Promise(resolve => { finish = resolve }))
  const source = bind(loader)
  const notify = vi.fn()
  onLazyLoadError(notify)
  owner.api.onLazyLoadError(notify)
  const pending = source.start()
  expect(bind(loader).start()).toBe(pending)
  await vi.advanceTimersByTimeAsync(4999)
  expect(loader).toHaveBeenCalledTimes(1)
  expect(notify).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(notify).toHaveBeenCalledExactlyOnceWith({
    type: 'subpackage', subpackage: ['catalog/cards'], errMsg: 'loadSubpackage: timeout'
  })
  finish({ default: 'ready' })
  await pending
  expect(source.current).toEqual({ default: 'ready' })
  expect(source.start()).toBe(pending)
  expect(vi.getTimerCount()).toBe(0)
})

it('allows a final failure after timeout, uses the most recent global delay and retries after rejection', async () => {
  const first = vi.fn(), second = vi.fn(), general = vi.fn()
  owner.api.onError(general)
  onLazyLoadError(first, 300)
  onLazyLoadError(second, 10)
  const source = bind(vi.fn().mockImplementationOnce(() => new Promise((_, reject) => {
    setTimeout(() => reject(Error('private network diagnostic')), 11)
  })).mockResolvedValue({ default: 'loaded' }))
  const failed = source.start().catch(error => error)
  await vi.advanceTimersByTimeAsync(10)
  expect(first).toHaveBeenCalledTimes(1)
  offLazyLoadError(first)
  await vi.advanceTimersByTimeAsync(1)
  expect((await failed).message).toBe('private network diagnostic')
  expect(second.mock.calls.map(row => row[0].errMsg)).toEqual(['loadSubpackage: timeout', 'loadSubpackage: fail'])
  expect(first).toHaveBeenCalledTimes(1)
  expect(general).not.toHaveBeenCalled()
  expect(source.current).toBeUndefined()
  await source.start()
  expect(source.current).toEqual({ default: 'loaded' })
  expect(vi.getTimerCount()).toBe(0)
})

it('keeps handlers local, protects callback data, and removes all listeners and late jobs on teardown', async () => {
  const source = bind(() => Promise.reject(Error('missing')))
  const next = vi.fn(), other = vi.fn()
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const mutation = (event: any) => { event.subpackage.length = 0; throw Error('handler') }
  onLazyLoadError(mutation)
  onLazyLoadError(next)
  const second = createAppErrors()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { miniProgramErrors: second })
  onLazyLoadError(other)
  await expect(source.start()).rejects.toThrow('missing')
  expect(log).toHaveBeenCalledTimes(1)
  expect(next).toHaveBeenCalledExactlyOnceWith({ type: 'subpackage', subpackage: ['catalog/cards'], errMsg: 'loadSubpackage: fail' })
  expect(other).not.toHaveBeenCalled()
  const fresh = bind(() => Promise.reject(Error('other')))
  expect(fresh).not.toBe(source)
  offLazyLoadError()
  await expect(fresh.start()).rejects.toThrow('other')
  expect(other).not.toHaveBeenCalled()
  onLazyLoadError(other, 3)
  const late = fresh.start().catch(() => {})
  second.dispose()
  await late
  await vi.advanceTimersByTimeAsync(5000)
  expect(other).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

it('routes main-package initialization errors to onError and rejects malformed listener options', async () => {
  expect(() => onLazyLoadError(undefined as any)).toThrow(TypeError)
  for (const invalid of [NaN, -1, 0.1, Infinity, 2147483648]) expect(() => onLazyLoadError(vi.fn(), invalid)).toThrow(RangeError)
  const error = vi.fn(), lazy = vi.fn()
  owner.api.onError(error)
  onLazyLoadError(lazy)
  await expect(bind(() => { throw Error('main') }, 'catalogue/item').start()).rejects.toThrow('main')
  expect(error).toHaveBeenCalledOnce()
  expect(lazy).not.toHaveBeenCalled()
})
