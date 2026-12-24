import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { mapImage } from './mapSample.htyf'
import { featureURL } from './catalog'
import { Input, Map, Text, View } from '@tarojs/components'
import { Action, Actions, confirmAction, Field, Hint, Listen } from './shared'
import BluetoothLink from './BluetoothLink'
import { byteLength, utf8 } from './bleProtocol'
import './index.scss'

export function Device() {
  const started = useRef(false)
  useEffect(() => () => { if (started.current) void Taro.stopCompass({}).catch(() => {}) }, [])
  return <>
    <Hint>iOS 仅支持异步电量查询，模拟器可能无法返回电量。</Hint>
    <Actions items={{
      getBatteryInfo: () => Taro.getBatteryInfo({}),
      checkIsOpenAccessibility: () => Taro.checkIsOpenAccessibility({}),
      getLocalIPAddress: () => Taro.getLocalIPAddress({}),
      '打开应用授权设置': () => Taro.openAppAuthorizeSetting({})
    }} />
    <Action label='getBatteryInfoSync' disabled={!Taro.canIUse('getBatteryInfoSync')} reason='请使用上方的异步查询。' run={() => Taro.getBatteryInfoSync()} />
    <Action label='打开系统蓝牙设置' disabled={!Taro.canIUse('openSystemBluetoothSetting')} reason='该入口仅在支持的 Android 设备上可用。' run={() => Taro.openSystemBluetoothSetting({})} />
    <Listen name='BatteryInfoChange' on={Taro.onBatteryInfoChange} off={Taro.offBatteryInfoChange} />
    <Hint>指南针需要真机传感器，开启后再监听。</Hint>
    <Action label='startCompass' run={async () => {
      await Taro.startCompass({})
      started.current = true
    }} />
    <Listen name='CompassChange' on={Taro.onCompassChange} off={Taro.offCompassChange} />
    <Action label='stopCompass' run={async () => {
      await Taro.stopCompass({})
      started.current = false
    }} />
  </>
}

export function Clipboard() {
  const [content, setContent] = useState('红糖云服')
  const [phoneNumber, setNumber] = useState('')
  return <>
    <Field label='示例文本' value={content} change={setContent} />
    <Actions items={{
      '写入剪贴板': () => Taro.setClipboardData({ data: content }),
      '读取并比较剪贴板': async () => {
        const { data } = await Taro.getClipboardData({})
        return { length: data.length, match: data === content }
      }
    }} />
    <Field label='接收号码（可选）' value={phoneNumber} change={setNumber} />
    <Action label='打开系统短信编辑页' run={() => Taro.sendSms({ phoneNumber, content })} />
  </>
}

export function MapDemo() {
  const [point, setPoint] = useState({ latitude: 30.657, longitude: 104.066 })
  const [show, setShow] = useState(false)
  const [locate, setLocate] = useState(false)
  const [clusterEvent, setClusterEvent] = useState('')
  const [mapEvent, setMapEvent] = useState('')
  const bound = useRef(false)
  const map = () => Taro.createMapContext('demo-map')
  const delta = (x: number, y: number) => ({
    latitude: Math.min(90, Math.max(-90, point.latitude + y)),
    longitude: Math.min(180, Math.max(-180, point.longitude + x))
  })
  const left = delta(-0.009, 0), right = delta(0.009, 0)
  const overlay = { id: 4, src: mapImage, bounds: { southwest: delta(-0.008, -0.006), northeast: delta(-0.002, 0) } }
  const markers = [0, 1, 2, 3, 4].map(i => ({
    id: i + 2, ...delta(i * 0.00009, 0.002), iconPath: '', title: '位置 ' + (i + 1), joinCluster: true
  }))
  function demo(name: string, label: string, run: () => unknown) {
    const enabled = Taro.canIUse('MapContext.' + name)
    return <Action label={label + ' · ' + name} run={run} disabled={!enabled || !show}
      reason={!enabled ? '当前宿主或运行时不支持此地图方法。' : ''} />
  }
  const northeast = { latitude: Math.min(90, point.latitude + 0.02), longitude: Math.min(180, point.longitude + 0.02) }
  const southwest = { latitude: Math.max(-90, point.latitude - 0.02), longitude: Math.max(-180, point.longitude - 0.02) }
  return <>
    <Hint>默认展示成都中心点。地图依赖宿主服务，定位需单独授权。</Hint>
    <Action label='显示地图' run={() => setShow(true)} />
    {show && <>
      <Map showLocation={locate} id='demo-map' style={{ height: 240, width: '100%' }} {...point} scale={14}
        onMarkerTap={event => setMapEvent('已点选标记 ' + event.detail.markerId)}
        onPoiTap={event => setMapEvent('已点选地点 · ' + event.detail.name)}
        onError={() => {
          setMapEvent('地图未能加载，请检查网络和地图服务。')
          Taro.showToast({ title: '地图服务不可用', icon: 'none' })
        }}
        markers={[{ id: 1, ...point, iconPath: '', title: '示例位置' }]} />
      <Hint>{mapEvent || '点击地图标记或地图服务提供的兴趣点，查看事件结果。'}</Hint>
    </>}
    <View className='demo-card'>
      <Text className='demo-link'>标记与路线</Text>
      <Hint>{show ? '平移和沿线移动使用中心标记。开启聚合后添加一组标记，可点击聚合点查看成员。' : '请先显示地图。'}</Hint>
      {demo('translateMarker', '平移中心标记', () => map().translateMarker({ markerId: 1, destination: right, autoRotate: false, rotate: 45, duration: 900 }))}
      {demo('moveAlong', '沿折线移动', () => map().moveAlong({ markerId: 1, path: [right, delta(0, 0.003), left, point], autoRotate: true, duration: 2400 }))}
      {demo('on', '监听聚合创建与点击', () => {
        if (bound.current) return '已在监听'
        const ctx = map()
        ctx.on('markerClusterCreate', result => {
          if ('clusters' in result) setClusterEvent('当前聚合点 ' + result.clusters.length + ' 个')
        })
        ctx.on('markerClusterClick', result => {
          if ('cluster' in result) setClusterEvent('成员编号 ' + result.cluster.markerIds.join('、'))
        })
        bound.current = true
        return '监听中，关闭页面后自动释放'
      })}
      {!!clusterEvent && <Text className='demo-output'>{clusterEvent}</Text>}
      {demo('initMarkerCluster', '开启标记聚合', () => map().initMarkerCluster({ gridSize: 64, zoomOnClick: true, enableDefaultStyle: true }))}
      {demo('addMarkers', '添加 5 个标记', () => map().addMarkers({ markers }))}
      {demo('removeMarkers', '移除 5 个标记', () => map().removeMarkers({ markerIds: markers.map(m => m.id) }))}
      {demo('setLocMarkerIcon', '授权并更换定位图标', async () => {
        await Taro.authorize({ scope: 'scope.userLocation' })
        await map().setLocMarkerIcon({ iconPath: mapImage })
        setLocate(true)
      })}
      {locate && <Action label='隐藏定位' run={() => setLocate(false)} />}
    </View>
    <View className='demo-card'>
      <Text className='demo-link'>地图图层与视野</Text>
      <Hint>使用内置图片。更新或移除前请先添加对应的图层，打开系统地图会离开当前页面。</Hint>
      {demo('addArc', '绘制三点圆弧', () => map().addArc({ id: 3, start: left, pass: delta(0, 0.005), end: right, color: '#3158d5', width: 4 }))}
      {demo('removeArc', '删除圆弧', () => map().removeArc({ id: 3 }))}
      {demo('addGroundOverlay', '添加图片覆盖层', () => map().addGroundOverlay(overlay))}
      {demo('updateGroundOverlay', '降低图层透明度', () => map().updateGroundOverlay({ ...overlay, opacity: 0.35 }))}
      {demo('removeGroundOverlay', '移除图片覆盖层', () => map().removeGroundOverlay({ id: overlay.id }))}
      {demo('setCenterOffset', '调整视野中心', () => map().setCenterOffset({ offset: [0.5, 0.35] }))}
      {demo('setCenterOffset', '恢复视野中心', () => map().setCenterOffset({ offset: [0.5, 0.5] }))}
      {demo('openMapApp', '打开系统地图', () => map().openMapApp({ ...point, destination: '示例位置' }))}
    </View>
    {show && <>
      <Hint>拖动地图后可移回标记点，或查看周围范围。坐标转换以地图左上角为原点。</Hint>
      <Actions items={{
        '读取中心 getCenterLocation': () => map().getCenterLocation({}),
        '可视区域 getRegion': () => map().getRegion({}),
        '缩放级别 getScale': () => map().getScale({}),
        '旋转角 getRotate': () => map().getRotate({}),
        '倾斜角 getSkew': () => map().getSkew({}),
        '移回标记点 moveToLocation': () => map().moveToLocation({ ...point }),
        '显示周边 includePoints': () => map().includePoints({ points: [northeast, southwest], padding: [24, 24, 24, 24] }),
        '限制拖动范围 setBoundary': () => map().setBoundary({ northeast, southwest }),
        '标记点转像素 toScreenLocation': () => map().toScreenLocation({ ...point }),
        '像素 (100, 100) 转经纬度 fromScreenLocation': () => map().fromScreenLocation({ x: 100, y: 100 })
      }} />
    </>}
    <Actions items={{
      '选择位置并更新坐标': async () => {
        const { latitude, longitude } = await Taro.chooseLocation({ ...point })
        setPoint({ latitude, longitude })
        return { latitude, longitude }
      },
      '打开位置': () => Taro.openLocation({ ...point, name: '示例位置' }),
      '获取模糊位置': () => Taro.getFuzzyLocation({ type: 'gcj02' })
    }} />
    <Listen name='LocationChangeError' on={Taro.onLocationChangeError} off={Taro.offLocationChangeError} />
  </>
}

export function Bluetooth() {
  const [linkActive, setLinkActive] = useState(false)
  const [deviceId, device] = useState('')
  const [serviceId, service] = useState('')
  const [characteristicId, characteristic] = useState('')
  const [pin, setPin] = useState('')
  const [bytes, setBytes] = useState('')
  const [ids, setIds] = useState<string[]>([])
  const [services, setServices] = useState<string[]>([])
  const [characteristics, setCharacteristics] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [connection, setConnection] = useState('')
  const session = useRef({ open: false, searching: false, connected: '', live: true, pending: false }).current
  const target = { deviceId, serviceId, characteristicId }
  const supported = Taro.canIUse('openBluetoothAdapter')
  const pairing = Taro.canIUse('makeBluetoothPair')
  const validPin = !!pin && byteLength(pin) <= 16
  const connected = !!deviceId && connection === deviceId
  const selected = connected && !!serviceId && !!characteristicId
  const found = useRef((e: Taro.onBluetoothDeviceFound.CallbackResult) => {
    if (session.live) setIds(prev => [...new Set([...prev, ...e.devices.map(d => d.deviceId)])].slice(-16))
  }).current

  function selectService(id: string) {
    service(id)
    characteristic('')
    setCharacteristics([])
  }
  function selectDevice(id: string) {
    device(id)
    setServices([])
    selectService('')
    setPin('')
    setBytes('')
  }
  async function stop() {
    if (!session.searching) return
    Taro.offBluetoothDeviceFound(found)
    await Taro.stopBluetoothDevicesDiscovery({})
    session.searching = false
  }
  async function disconnect() {
    if (!session.connected) return
    await Taro.closeBLEConnection({ deviceId: session.connected })
    session.connected = ''
    if (session.live) setConnection('')
  }
  async function close() {
    try {
      await stop()
      await disconnect()
    } finally {
      if (session.open) await Taro.closeBluetoothAdapter({})
      Object.assign(session, { open: false, searching: false, connected: '' })
      if (session.live) {
        setConnection('')
        selectDevice('')
        setIds([])
      }
    }
  }
  useEffect(() => {
    session.live = true
    function change(e: Taro.onBLEConnectionStateChange.CallbackResult) {
      if (!e.connected && e.deviceId === session.connected) {
        session.connected = ''
        setConnection('')
      }
    }
    if (supported) Taro.onBLEConnectionStateChange(change)
    return () => {
      session.live = false
      if (supported && Taro.canIUse('offBLEConnectionStateChange')) Taro.offBLEConnectionStateChange(change)
      void close().catch(() => {})
    }
  }, [session, supported])

  function action(label: string, run: () => unknown, enabled = true) {
    return <Action label={label} disabled={!enabled || busy} run={async () => {
      if (session.pending) return '请等待当前操作结束'
      session.pending = true
      setBusy(true)
      try { return await run() } finally {
        session.pending = false
        if (session.live) setBusy(false)
        else await close().catch(() => {})
      }
    }} />
  }

  function other(id: string) {
    return async () => {
      if (session.open && !await confirmAction('切换模式会断开当前蓝牙连接，是否继续？')) return '已取消'
      await close()
      return Taro.navigateTo({ url: featureURL(id) })
    }
  }
  return <>
    <BluetoothLink blocked={busy || session.open} onActive={setLinkActive} />
    {!linkActive && <>
    <View className='demo-card'>
      <Text className='demo-link'>手动调试</Text>
      <Hint>下方可手动搜索、连接和读写设备，也可切换至外设或信标模式。</Hint>
      {action('蓝牙外设与广播', other('peripheral'))}
      {action('iBeacon 蓝牙信标', other('beacon'))}
    </View>
    <View className='demo-card'>
      <Text className='demo-link'>01　适配器与扫描</Text>
      <Hint>{supported ? '需要真机蓝牙。打开适配器后开始搜索，点选设备 ID 或手动填写。' : '当前宿主未提供蓝牙适配器。'}</Hint>
      {action('打开蓝牙适配器', async () => {
        try {
          const opened = await Taro.openBluetoothAdapter({})
          session.open = true
          return opened
        } catch (error) {
          // A failed availability check may still have installed SDK listeners.
          await Taro.closeBluetoothAdapter({}).catch(() => {})
          throw error
        }
      }, supported && !session.open)}
      {session.open && <Hint>{session.searching ? '正在扫描，请在下方选择设备。' : '适配器已打开'}</Hint>}
      {action('查询适配器状态', () => Taro.getBluetoothAdapterState({}), session.open)}
      {action('开始搜索设备', async () => {
        Taro.onBluetoothDeviceFound(found)
        session.searching = true
        try { return await Taro.startBluetoothDevicesDiscovery({}) }
        catch (err) { Taro.offBluetoothDeviceFound(found); session.searching = false; throw err }
      }, session.open && !session.searching)}
      {action('停止搜索设备', stop, session.searching)}
      {action('获取已发现设备', async () => {
        const result = await Taro.getBluetoothDevices({})
        setIds(result.devices.map(item => item.deviceId))
        return result
      }, session.open)}
      <Listen name='BluetoothAdapterStateChange' on={Taro.onBluetoothAdapterStateChange} off={Taro.offBluetoothAdapterStateChange} />
      {ids.map(id => <Text key={id} className='demo-output' onClick={() => { if (!busy && !connection) selectDevice(id) }}>{id}</Text>)}
    </View>
    <View className='demo-card'>
      <Text className='demo-link'>02　连接与配对</Text>
      {connection ? <Text className='demo-output'>已连接 · {connection}</Text> : <Field label='设备 ID' value={deviceId} change={selectDevice} />}
      {action('连接设备', async () => {
        await stop()
        const result = await Taro.createBLEConnection({ deviceId, timeout: 10000 })
        session.connected = deviceId
        setConnection(deviceId)
        return result
      }, session.open && !!deviceId && !connection)}
      {action('断开连接', disconnect, connected)}
      <Listen name='BLEConnectionStateChange' on={Taro.onBLEConnectionStateChange} off={Taro.offBLEConnectionStateChange} />
      <Hint>{!pairing ? '主动配对与查询配对状态需要 Android 真机。' : pin && !validPin
        ? 'PIN 超出 16 字节或包含无效字符。' : '仅需主动配对的设备才要填写 PIN。请输入原始 PIN（1 至 16 个 UTF-8 字节）。'}</Hint>
      <Input className='demo-input' password placeholder='设备配对 PIN' value={pin} disabled={!pairing || busy} onInput={e => setPin(e.detail.value)} />
      {action('查询配对状态', () => Taro.isBluetoothDevicePaired({ deviceId }), session.open && !!deviceId && Taro.canIUse('isBluetoothDevicePaired'))}
      {action('发起配对', async () => {
        if (!await confirmAction('配对此设备？' + deviceId)) return '已取消'
        setPin('')
        return Taro.makeBluetoothPair({ deviceId, pin: Taro.arrayBufferToBase64(utf8(pin).buffer) })
      }, session.open && !!deviceId && pairing && validPin)}
      {action('读取信号强度', () => Taro.getBLEDeviceRSSI({ deviceId }), connected)}
      {action('查询 MTU', () => Taro.getBLEMTU({ deviceId }), connected && Taro.canIUse('getBLEMTU'))}
      {action('设置 MTU 为 128', () => Taro.setBLEMTU({ deviceId, mtu: 128 }), connected && Taro.canIUse('setBLEMTU'))}
      <Listen name='BLEMTUChange' on={Taro.onBLEMTUChange} off={Taro.offBLEMTUChange} />
    </View>
    <View className='demo-card'>
      <Text className='demo-link'>03　服务与特征</Text>
      <Hint>连接后查询服务和特征，点选 UUID 即可填入。</Hint>
      {action('查询服务列表', async () => {
        const result = await Taro.getBLEDeviceServices({ deviceId })
        setServices(result.services.map(item => item.uuid))
        return result
      }, connected)}
      {services.map(id => <Text key={id} className='demo-output' onClick={() => selectService(id)}>{id}</Text>)}
      <Field label='服务 UUID' value={serviceId} change={selectService} />
      {action('查询已连接设备', () => Taro.getConnectedBluetoothDevices({ services: serviceId ? [serviceId] : [] }), session.open)}
      {action('查询特征列表', async () => {
        const result = await Taro.getBLEDeviceCharacteristics({ deviceId, serviceId })
        setCharacteristics(result.characteristics.map(item => item.uuid))
        return result
      }, connected && !!serviceId)}
      {characteristics.map(id => <Text key={id} className='demo-output' onClick={() => characteristic(id)}>{id}</Text>)}
      <Field label='特征 UUID' value={characteristicId} change={characteristic} />
      <Listen name='BLECharacteristicValueChange' on={Taro.onBLECharacteristicValueChange} off={Taro.offBLECharacteristicValueChange} />
      {action('读取特征值', () => Taro.readBLECharacteristicValue(target), selected)}
      {action('订阅特征通知', () => Taro.notifyBLECharacteristicValueChange({ ...target, state: true }), selected)}
      {action('取消特征通知', () => Taro.notifyBLECharacteristicValueChange({ ...target, state: false }), selected)}
      <Field label='写入测试字节（十六进制）' value={bytes} change={setBytes} />
      {action('写入特征值', async () => {
        const pairs = bytes.replace(/\s/g, '')
        if (!/^(?:[\da-f]{2}){1,20}$/i.test(pairs)) throw Error('请输入 1 至 20 个完整字节')
        if (!await confirmAction('向 ' + deviceId + ' 写入 ' + pairs + '？')) return '已取消'
        const value = new Uint8Array(pairs.match(/../g)!.map(pair => parseInt(pair, 16))).buffer
        return Taro.writeBLECharacteristicValue({ ...target, value })
      }, selected && !!bytes)}
      {action('关闭蓝牙适配器', close, session.open)}
    </View>
    </>}
  </>
}
