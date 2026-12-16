import type Taro from '@tarojs/taro'

// Read from the current sandbox, not a client captured when the shared package loaded.
type HostClient = {
  getMenuButtonBoundingClientRect?: typeof Taro.getMenuButtonBoundingClientRect
  getWindowInfo?: typeof Taro.getWindowInfo
  bindTaroRuntime?: (runtime: object, cleanup?: () => void, workers?: unknown) => void
  taro?: Partial<typeof Taro>
}

export function hostClient (): HostClient | undefined {
  return (globalThis as typeof globalThis & { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: HostClient }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
}

// Only use this for entries with an independent host implementation.
// Routing a page method back through the host would recurse into its bound runtime.
export function withHost<F extends (...args: any[]) => any> (key: keyof typeof Taro, fallback: F): F {
  return function (...args: Parameters<F>) {
    const api = hostClient()?.taro
    const method = api?.[key]
    return typeof method === 'function' ? Reflect.apply(method, api, args) : fallback(...args)
  } as F
}
