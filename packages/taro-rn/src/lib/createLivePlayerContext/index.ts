import { getLivePlayerLocator } from '@htyf-mp/taro-runtime-rn'
import { invoke } from '../../utils/result'

// The official context is callback-based. Keep the operation internal so a
// failure is delivered once, without unhandled rejections in callback callers.
export function createLivePlayerContext (id: string, component?: object): Taro.LivePlayerContext {
  const locate = getLivePlayerLocator(id, component)
  type Method = keyof Taro.LivePlayerContext
  function run (name: Method, options: Taro.LivePlayerContext.PlayOption | undefined, work: () => void) {
    void invoke(name, options, () => { work(); return {} }).catch(() => {})
  }
  function casting (name: Method) {
    return (options?: Taro.LivePlayerContext.PlayOption) =>
      run(name, options, () => { throw Error('not supported') })
  }
  return {
    play: opts => run('play', opts, () => locate().play()),
    pause: opts => run('pause', opts, () => locate().pause()),
    resume: opts => run('resume', opts, () => locate().resume()),
    stop: opts => run('stop', opts, () => locate().stop()),
    mute: opts => run('mute', opts, () => locate().mute()),
    requestFullScreen: opts => run('requestFullScreen', opts, () => locate().fullScreen(true, opts?.direction)),
    exitFullScreen: opts => run('exitFullScreen', opts, () => locate().fullScreen(false)),
    requestPictureInPicture: opts => run('requestPictureInPicture', opts, () => locate().picture(true)),
    exitPictureInPicture: opts => run('exitPictureInPicture', opts, () => locate().picture(false)),
    snapshot: (opts: Taro.LivePlayerContext.SnapshotOption & {
      sourceType?: 'stream' | 'view', quality?: 'raw' | 'compressed'
    } = {}) => {
      void invoke('snapshot', opts, () => {
        const { quality = 'raw', sourceType = 'stream' } = opts
        if (sourceType !== 'stream') throw Error('unsupported sourceType')
        if (quality !== 'raw' && quality !== 'compressed') throw Error('invalid quality')
        return locate().snapshot(quality)
      }).catch(() => {})
    },
    exitCasting: casting('exitCasting'), reconnectCasting: casting('reconnectCasting'),
    startCasting: casting('startCasting'), switchCasting: casting('switchCasting')
  }
}
