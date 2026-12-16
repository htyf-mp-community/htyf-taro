import { watchHeadingAsync } from 'expo-location'
import { Platform } from 'react-native'
import { withHost } from '../utils/host'
import { invoke } from '../utils/result'
import { events } from '../utils/task'

export function createCompass () {
  const listeners = events<Parameters<Taro.onCompassChange.Callback>[0]>()
  type Session = { subscription?: { remove(): void } }
  let active: Session | undefined
  function stop () {
    const previous = active
    active = undefined
    previous?.subscription?.remove()
  }
  function startCompass (opts: Taro.startCompass.Option = {}) {
    return invoke('startCompass', opts, async () => {
      if (active) throw new Error('already listening')
      const session: Session = {}
      active = session
      try {
        const subscription = await watchHeadingAsync(({ magHeading, accuracy }) => {
          if (active !== session || !Number.isFinite(magHeading) || magHeading < 0) return
          const quality = ['unreliable', 'low', 'medium', 'high'][accuracy] ?? 'unknown'
          listeners.emit({ direction: magHeading % 360, accuracy: Platform.OS === 'android' ? quality : accuracy })
        }, () => { if (active === session) stop() })
        if (active !== session) {
          subscription.remove()
          throw new Error('cancelled')
        }
        session.subscription = subscription
        return {}
      } catch (error) {
        if (active === session) stop()
        throw error
      }
    })
  }
  function stopCompass (opts: Taro.stopCompass.Option = {}) {
    return invoke('stopCompass', opts, () => { stop(); return {} })
  }
  return { startCompass, stopCompass, onCompassChange: listeners.on, offCompassChange: listeners.off }
}

const local = createCompass()
export const startCompass = withHost('startCompass', local.startCompass)
export const stopCompass = withHost('stopCompass', local.stopCompass)
export const onCompassChange = withHost('onCompassChange', local.onCompassChange)
export const offCompassChange = withHost('offCompassChange', local.offCompassChange)
