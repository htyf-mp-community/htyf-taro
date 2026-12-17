import Taro from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'
import { Badge } from '../design'
import { Action, Hint } from '../shared'
import { examplesFor, externalExamples } from '../platforms'
import { checkVision, benchmark, probeHost, renderer, resolveMethod } from './host.htyf'
import { SdkExamples } from './SdkExamples.htyf'
import '../index.scss'

function Controls({ name }: { name: string }) {
  switch (name) {
    case 'getRenderer': return <Action label='读取渲染器' run={renderer} />
    case 'getDeviceBenchmarkInfo': return <Action label='读取设备信息' run={benchmark} />
    case 'isVKSupport': return <Action label='查询 VisionKit 版本' run={checkVision} />
  }
  if (externalExamples[name][2] === 'SDK 实测') return <SdkExamples name={name} />
  const guarded = ['setWindowSize', 'startLocationUpdateBackground', 'startSoterAuthentication', 'setWifiList'].includes(name)
  const sync = name === 'getXrFrameSystem' || name === 'createVKSession'
  const unavailable = guarded || !resolveMethod(name)
  return <>
    {unavailable && <Button disabled className='demo-muted'>{name} · 暂不可用</Button>}
    {name === 'createVKSession' && <Action label='查询 VisionKit 版本' run={checkVision} />}
    {name === 'setWindowSize' && <Action label='读取当前窗口' run={() => {
      const { windowWidth, windowHeight } = Taro.getWindowInfo()
      return { windowWidth, windowHeight }
    }} />}
    {name === 'startLocationUpdateBackground' && <Action label='查看定位授权' run={async () => {
      const { authSetting } = await Taro.getSetting({})
      return { location: authSetting['scope.userLocation'] ?? '未授权', background: Taro.canIUse(name) }
    }} />}
    {(!sync || !unavailable) && <Action label={sync ? '检查同步接口' : guarded ? '验证前置条件与失败回调' : '检查宿主回调'} run={() => probeHost(name)} />}
  </>
}

export function PlatformLab({ name }: { name: string }) {
  const [title, , kind, note] = externalExamples[name]
  const method = resolveMethod(name)
  return <View className='demo'>
    <View className='demo-head'>
      <Badge icon={kind === 'SDK 实测' ? 'api' : kind === '环境查询' ? 'device' : 'lock'} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text className='demo-head-name'>{title}</Text>
        <Text className='demo-head-meta'>{name}</Text>
      </View>
    </View>
    <View className='demo-card'>
      <Text className='demo-title'>{kind}</Text>
      <Hint>{note}</Hint>
      <Controls name={name} />
    </View>
    <View className='demo-card'>
      <Text className='demo-link'>平台调用示例</Text>
      <Text selectable className='demo-output'>{examplesFor(name)}</Text>
      <Hint>{method ? method.source + ' 同名接口已启用。'
        : kind === 'SDK 实测' ? '当前宿主未提供此服务，请使用包含新版 RN SDK 的宿主。' : '当前宿主未启用同名接口。'}</Hint>
    </View>
  </View>
}
