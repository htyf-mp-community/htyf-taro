type Scope = 'scope.camera' | 'scope.userLocation'
type Client = {
  miniProgramPermissions?: {
    request(scope: Scope, referrer?: string): Promise<void>
    allowed(scope: Scope): boolean
    subscribe(scope: Scope, callback: (allowed: boolean) => void): () => void
  }
  taro?: { authorize?(opts: { scope: Scope }): Promise<unknown> }
}

// Capture one sandbox per mount. A later foreground app must not grant
// permission to a camera or map that is already on screen.
export function permissionClient () {
  return (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Client }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
}
