import * as React from 'react'

export function createScrollPosition () {
  let position = { top: 0, height: 0 }
  const listeners = new Set<() => void>()
  return {
    read: () => position,
    update (top: number, height: number) {
      if (position.top === top && position.height === height) return
      position = { top, height }
      listeners.forEach(fn => fn())
    },
    subscribe (fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    }
  }
}
export const ScrollPosition = React.createContext(createScrollPosition())
export function useScrollPosition () {
  const store = React.useContext(ScrollPosition)
  return React.useSyncExternalStore(store.subscribe, store.read)
}
