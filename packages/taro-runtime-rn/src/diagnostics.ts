type Client = {
  setMiniProgramAdPage?: (id: string, action: 'focus' | 'blur' | 'unload') => void
  recordMiniProgramLifecycle?: (scope: 'App' | 'Page', event: string, path?: string) => void
}

export function setAdPage (id: string, action: 'focus' | 'blur' | 'unload') {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Client }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  client?.setMiniProgramAdPage?.(id, action)
}

// The host owns the recording policy. Never forward page options or event data.
export function traceLifecycle (scope: 'App' | 'Page', event: string, path?: string) {
  if (event === 'onPageScroll') return
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Client }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const name = event === 'componentDidShow' ? 'onShow' : event === 'componentDidHide' ? 'onHide' : event
  client?.recordMiniProgramLifecycle?.(scope, name, path)
}
