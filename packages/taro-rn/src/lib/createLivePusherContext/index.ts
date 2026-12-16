import { getLivePusherLocator } from '@htyf-mp/taro-runtime-rn'
import { invoke } from '../../utils/result'

export function createLivePusherContext (): Taro.LivePusherContext {
  const locate = getLivePusherLocator()
  type Method = keyof Taro.LivePusherContext
  function run (method: Method, opts?: Taro.LivePusherContext.StartOption, value?: number) {
    void invoke(method, opts, () => locate().command(method, value)).catch(() => {})
  }
  function unsupported (method: Method) {
    return (opts?: Taro.LivePusherContext.StartOption) => {
      void invoke(method, opts, () => { throw Error('not supported') }).catch(() => {})
    }
  }
  return {
    start: opts => run('start', opts), stop: opts => run('stop', opts),
    pause: opts => run('pause', opts), resume: opts => run('resume', opts),
    startPreview: opts => run('startPreview', opts), stopPreview: opts => run('stopPreview', opts),
    switchCamera: opts => run('switchCamera', opts), toggleTorch: opts => run('toggleTorch', opts),
    getMaxZoom: opts => {
      void invoke('getMaxZoom', opts, () => locate().command('getMaxZoom') as Promise<{ maxZoom: string }>).catch(() => {})
    },
    setZoom: opts => run('setZoom', opts, opts?.zoom),
    pauseBGM: unsupported('pauseBGM'), playBGM: unsupported('playBGM'), resumeBGM: unsupported('resumeBGM'),
    stopBGM: unsupported('stopBGM'), setBGMVolume: unsupported('setBGMVolume'),
    sendMessage: unsupported('sendMessage'), setMICVolume: unsupported('setMICVolume'), snapshot: unsupported('snapshot')
  }
}
