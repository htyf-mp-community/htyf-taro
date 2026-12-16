export type DeviceScope = 'scope.camera' | 'scope.record' | 'scope.writePhotosAlbum' | 'scope.userLocation' | 'scope.userFuzzyLocation'

export type DeviceAccess = {
  request(scope: DeviceScope, referrer?: string): Promise<void>
  privacy?(referrer: string): Promise<void>
  allowed(scope: DeviceScope): boolean
  subscribe(scope: DeviceScope, listener: (allowed: boolean) => void): () => void
}

// A compiled page and the host may have separate copies of the Taro runtime.
// Always capture the owning client's service before starting native work.
export function deviceAccess (): DeviceAccess | undefined {
  return (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: {
    miniProgramPermissions?: DeviceAccess
  } }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__?.miniProgramPermissions
}

export function checkAccess (access: DeviceAccess | undefined, scope: DeviceScope) {
  if (access && !access.allowed(scope)) throw new Error('auth deny')
}
