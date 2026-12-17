import { useEffect, useRef, useState, type PropsWithChildren } from 'react'
import { Button, Input, Text, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { Glyph } from './Artwork.htyf'
import './index.scss'

export const Hint = ({ children }: PropsWithChildren) => <Text className='demo-hint'>{children}</Text>
export function Field({ label, value, change }: { label: string, value: string, change: (s: string) => void }) {
  const [focused, setFocused] = useState(false)
  return <View><Text className='demo-field-label'>{label}</Text><Input className='demo-input' placeholder={label} value={value}
    style={focused ? {borderColor: '#4466dc', backgroundColor: '#fff'} : {}}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onInput={e => change(e.detail.value)} /></View>
}

function format(value: unknown) {
  if (value === undefined) return '已调用'
  if (Array.isArray(value) && value.every(v => typeof v === 'number')) return JSON.stringify(value.slice(0, 32))
  if (value instanceof Error) return value.message
  if (typeof value === 'string') return value.length > 800 ? value.slice(0, 800) + '…' : value
  try {
    const text = JSON.stringify(value, (key, v) => {
      if (/token|password|signature|secret|encryptedData|sessionKey|openid/i.test(key)) return '***'
      if (typeof v === 'string' && v.startsWith('file://')) return v.split('/').pop()
      if (v instanceof ArrayBuffer) return Array.from(new Uint8Array(v).slice(0, 32))
      return v
    }, 2)
    return text.length > 800 ? text.slice(0, 800) + '…' : text
  } catch { return String(value) }
}

type ActionProps = { label: string, run: () => unknown, disabled?: boolean, reason?: string }

export function Control({ label, run, disabled, active }: ActionProps & { active?: boolean }) {
  const state = disabled ? ' demo-control-off' : active ? ' demo-control-active' : ''
  return <Button className={'demo-control' + state} disabled={!!disabled}
    onClick={() => { if (!disabled) run() }}>
    <Text style={{ color: disabled ? '#596980' : active ? '#ffffff' : '#2546aa' }}>{label}</Text>
  </Button>
}
const descriptions: Record<string, string> = {
  canIUse: '检测当前环境是否支持', getEnv: '读取运行环境', getApp: '查看应用实例字段',
  getTabBar: '检查自定义菜单', getAccountInfoSync: '读取账号信息', getLaunchOptionsSync: '查看启动参数',
  getDeviceInfo: '读取设备信息', getWindowInfo: '查看窗口尺寸', getSystemInfoAsync: '读取系统信息',
  getSystemSetting: '读取系统设置', getExtConfig: '读取扩展配置', getExtConfigSync: '同步读取扩展配置',
  getPerformance: '查看近期性能记录', getBatteryInfo: '读取电量', getBatteryInfoSync: '同步读取电量',
  getLocalIPAddress: '查看本机 IP 地址', checkIsOpenAccessibility: '检查无障碍服务',
  startCompass: '启动指南针', stopCompass: '停止指南针', getNetworkType: '读取网络类型'
}

const fileLabels: Record<string, string> = {
  readCompressedFile: '读取 Brotli 文件', readCompressedFileSync: '同步读取 Brotli 文件',
  readZipEntry: '读取 ZIP 指定条目', unzip: '解压 ZIP 并读取文件', openDocument: '打开文件预览'
}

function actionName(label: string) {
  if (Object.prototype.hasOwnProperty.call(descriptions, label)) return [descriptions[label], label]
  if (label.startsWith('FileSystemManager.')) {
    const title = fileLabels[label.split('.')[1]]
    if (title) return [title, label]
  }
  const parts = label.split(' · ')
  if (parts.length === 2 && /^[A-Za-z][\w.]+$/.test(parts[1])) return parts
  return [label]
}

export function Action({ label, run, disabled, reason }: ActionProps) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState(false)
  const running = useRef(false)
  const [title, method] = actionName(label)
  const target = useRouter().params.target
  const matched = !!target && (target === label || target === method ||
    (target.startsWith('MapContext.') && target.slice(11) === method))
  const lines = result.split('\n')
  const lengthy = lines.length > 10 || result.length > 260
  async function invoke() {
    if (disabled || running.current) return
    running.current = true
    setBusy(true)
    setResult('')
    setDetail(false)
    try {
      const value = await run()
      const text = format(value)
      setFailed(/^fail · |:fail\b/.test(text))
      setResult(text || '返回空字符串')
    } catch (error) {
      setFailed(true)
      setResult(format(error) || '调用失败')
    } finally {
      running.current = false
      setExpanded(true)
      setBusy(false)
    }
  }
  const tint = disabled ? '#687793' : busy ? '#344fb2' : '#3155c9'
  return <View className='demo-action' id={matched && !target.startsWith('MapContext.') ? 'demo-target' : undefined}>
    <Button disabled={disabled || busy} className='demo-run' onClick={invoke}
      style={{ height: 'auto', ...(matched ? {borderColor: '#4266dc', backgroundColor: '#edf2ff'} : {}), ...(disabled ? { backgroundColor: '#edf1f7', borderColor: '#e1e7ef' } : {}) }}
      hoverStyle={{ backgroundColor: '#e6edff' }}>
      <View className='demo-run-row'>
        <View className='demo-run-copy'>
          <Text className='demo-run-label' style={disabled ? { color: '#596b84' } : {}}>{title}</Text>
          {!!method && <Text className='demo-signature' selectable={false}>{method}</Text>}
        </View>
        <View className='demo-run-end' style={disabled ? { backgroundColor: '#e1e8f1' } : {}}>
          <Glyph name={disabled ? 'lock' : busy ? 'timer' : 'play'} size={15} color={tint} />
        </View>
      </View>
    </Button>
    {busy && <Text className='demo-wait'>正在调用，等待返回…</Text>}
    {!!disabled && !!reason && <Text className='demo-reason'>{reason}</Text>}
    {!!result && <View className='demo-result' style={failed ? {backgroundColor:'#fff0eb'} : {}}>
      <View className='demo-result-heading' onClick={() => setExpanded(!expanded)}>
        <Glyph name={failed ? 'info' : 'check'} color={failed ? '#bd4134' : '#007667'} size={17} />
        <Text className='demo-result-label' style={failed ? {color:'#ad3529'} : {}}>{failed ? (result.startsWith('fail · ') ? '失败回调' : '调用失败') : '返回结果'}</Text>
        <Text className='demo-dismiss'>{expanded ? '收起' : '查看结果'}</Text>
        <Glyph name={expanded ? 'up' : 'down'} size={13} color='#47637a' />
      </View>
      {expanded && <>
        <Text className='demo-result-value' selectable>{lengthy && !detail ? lines.slice(0, 7).join('\n').slice(0, 240) + '…' : result}</Text>
        {lengthy && <View onClick={() => setDetail(!detail)}><Text className='demo-more'>{detail ? '只看摘要' : '展开更多'}</Text></View>}
      </>}
    </View>}
  </View>
}

export function Actions({ items }: { items: Record<string, () => unknown> }) {
  return <>{Object.entries(items).map(([label, run]) => <Action key={label} label={label} run={run} />)}</>
}

type Subscribe = (fn: (data?: unknown) => void) => void
export function Listen({ name, on, off }: { name: string, on: Subscribe, off: Subscribe }) {
  const [value, setValue] = useState('')
  const [active, setActive] = useState(false)
  const listener = useRef((data?: unknown) => setValue(new Date().toLocaleTimeString() + ' ' + format(data))).current
  const subscribed = useRef(false)
  const supported = Taro.canIUse('on' + name) && Taro.canIUse('off' + name)
  useEffect(() => () => {
    if (subscribed.current) off(listener)
  }, [off, listener])
  return <>
    <Action disabled={!supported} reason='当前设备或宿主未提供这组事件的注册和取消方法。' label={(active ? '取消监听 · ' : '开始监听 · ') + name} run={() => {
      if (active) off(listener)
      else {
        setValue('')
        on(listener)
      }
      subscribed.current = !active
      setActive(!active)
      return active ? '已取消' : '等待事件'
    }} />
    {active && !!value && <Text className='demo-output'>{value}</Text>}
  </>
}

export async function confirmAction(content: string) {
  const result = await Taro.showModal({ title: '确认操作', content })
  return result.confirm
}

export function https(url: string) {
  if (!/^https:\/\/[^\s/]+/i.test(url)) throw Error('请先填写 HTTPS 地址')
  return url
}
