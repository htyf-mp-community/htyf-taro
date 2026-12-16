import { Alert } from 'react-native'

// Owned by a mounted screen, not the path. A late alert response must never
// dispatch an old navigation action into a different screen.
export function createPageReturn () {
  let state = { enabled: false, hidden: false }
  let message = ''
  let pending: (() => void) | undefined
  let closed = false
  const listeners = new Set<() => void>()
  function update (next: typeof state) {
    if (closed) throw new Error('page unavailable')
    state = next
    listeners.forEach(listener => listener())
  }
  function cancel () { pending = undefined }
  function ask (back: () => void) {
    if (closed || pending) return
    if (!message) return back()
    const finish = (confirmed: boolean) => {
      if (pending !== leave) return
      cancel()
      if (confirmed) back()
    }
    const leave = () => finish(true)
    const stay = () => finish(false)
    pending = leave
    try {
      Alert.alert('提示', message, [
        { text: '取消', style: 'cancel', onPress: stay },
        { text: '确定', onPress: leave }
      ], { cancelable: true, onDismiss: stay })
    } catch (error) {
      cancel()
      throw error
    }
  }
  return {
    ask, cancel,
    snapshot: () => state,
    subscribe (listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    setMessage (next?: string) {
      if (next !== undefined && (typeof next !== 'string' || !next.trim())) throw new Error('invalid message')
      if (message !== next) cancel()
      message = next ?? ''
      update({ ...state, enabled: !!message })
    },
    hideHome () { update({ ...state, hidden: true }) },
    dispose () {
      closed = true
      cancel()
      listeners.clear()
    }
  }
}

export type PageReturn = ReturnType<typeof createPageReturn>
