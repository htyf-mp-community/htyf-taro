import { useSyncExternalStore } from 'react'

function subscribe(update: () => void) {
  window.addEventListener('resize', update)
  return () => window.removeEventListener('resize', update)
}

export function useWindowDimensions() {
  const width = useSyncExternalStore(subscribe, () => document.documentElement.clientWidth)
  return { width }
}
export const environment = { platform: 'web', renderer: 'DOM' }
