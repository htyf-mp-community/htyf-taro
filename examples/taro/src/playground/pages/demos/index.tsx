import { useState, type PropsWithChildren } from 'react'
import Taro, { useRouter } from '@tarojs/taro'
import { Input, Text, View } from '@tarojs/components'
import { DeviceShortcuts } from './DeviceShortcuts.htyf'
import { destination, apisSections, componentsSections, extensions, objectMethods, limitations, type Group } from './catalog'
import { inWx, inWeapp, externalExamples, type LabKind } from './platforms'
import { Badge, Section } from './design'
import { Glyph, type SymbolName } from './Artwork.htyf'
import './design.scss'
import './index.scss'

const icons: Record<string, SymbolName> = {
  基础与生命周期: 'cycle', 路由与分享: 'path', 界面与交互: 'style', 网络通信: 'network',
  数据与文件: 'files', 多媒体: 'media', 地图与位置: 'pin', 设备能力: 'device',
  开放接口: 'lock', 框架能力: 'hook', 微信生态: 'lock', 红糖扩展: 'api',
  视图容器: 'component', 基础内容: 'style', 表单组件: 'check', 导航: 'path',
  媒体与画布: 'media', 开放能力: 'network'
}
const apiSections: Record<string, Group[]> = { ...apisSections, 红糖扩展: extensions }
// Preserve case-sensitive API identifiers. iOS otherwise changes e.g. wx. to We.
const identifierInput = { autoCapitalize: 'none', autoCorrect: false, spellCheck: false } as const
const filters = ['全部', '微信 Wx', 'Taro 微信端', '宿主预留', '平台差异']
const platformNames = Object.keys(externalExamples)

// Chinese keyboards can emit a full-width separator even for an English API name.
function normalize(query: string) {
  return query.trim().replace(/\s*[。．.]\s*/g, '.').replace(/\s*[（(]\s*[）)]$/, '').toLowerCase()
}

function keyword(query: string) {
  return normalize(query).replace(/^(?:wx|taro)\./, '')
}

const synonyms: Record<string, string[]> = {
  http: ['分块请求', '上传进度', '下载进度', '取消请求', '响应头', '请求拦截'],
  record: ['录音管理器', '录音分帧', '录音中断'],
  editor: ['富文本编辑器', '撤销', '重做', '插入图片'],
  audio: ['内部音频', '进度监听', '音频跳转'],
  nfc: ['近场通信', '读卡', '写卡', '标签', 'NDEF', 'NFC读卡', 'NFC写卡', 'NFC标签'],
  video: ['视频剪辑', '剪辑视频', '编辑视频', '视频裁剪', '视频压缩', '剪视频'],
  wifi: ['无线网络', '无线局域网', '热点', '连接WiFi', '附近网络'],
  peripheral: ['BLE外设', '低功耗蓝牙', '蓝牙广播'],
  beacon: ['附近信标'],
  ble: ['BLE', '低功耗蓝牙', '蓝牙连接', '蓝牙扫描', '蓝牙配对', '蓝牙读写']
}
const plain = (s: string) => s.toLowerCase().replace(/[\s\-‐‑–、]/g, '')
export function matches(group: Group, query: string) {
  const term = keyword(query)
  const terms = [group.title, ...(synonyms[group.focus || group.panel || ''] || [])]
  return terms.some(title => plain(title).includes(plain(term)))
    ? group.names
    : group.names.filter(name => name.toLowerCase().includes(term))
}

export function matchingMethods(group: Group, query: string) {
  const term = keyword(query)
  return group.names.flatMap(name => objectMethods[name] || [])
    .filter(method => method.toLowerCase().includes(term))
}

export function search(isAPI: boolean, query: string, filter: string) {
  const sections = isAPI ? apiSections : componentsSections
  const normalized = normalize(query)
  const wx = isAPI && (filter === '微信 Wx' || normalized.startsWith('wx.'))
  const taro = isAPI && normalized.startsWith('taro.')
  const allow = (name: string) => (!wx || inWx(name)) && (filter !== 'Taro 微信端' || inWeapp(name))
    && (!taro || !['getXrFrameSystem', 'getDeviceBenchmarkInfo'].includes(name))
  const groups = Object.entries(sections).map(([title, list], index) => {
    const rows = list.map(group => {
      const names = matches(group, query).filter(allow)
      const methods = matchingMethods({ ...group, names: group.names.filter(allow) }, query)
      const blocked = group.names.filter(allow).flatMap(name => limitations[name]?.methods || [])
        .filter(method => method.toLowerCase().includes(keyword(query)))
      return { group, names, methods, blocked }
    }).filter(row => row.names.length || row.methods.length || row.blocked.length)
    return { title, rows, index, count: rows.reduce((n, r) => n + r.names.length, 0) }
  }).filter(section => section.rows.length && filter !== '平台差异' && (filter !== '宿主预留' || section.title === '微信生态'))
  const platformRows = isAPI ? platformNames.filter(name =>
    (filter !== '宿主预留' || externalExamples[name][2] !== 'SDK 实测') && allow(name) && (name.toLowerCase().includes(keyword(query)) || externalExamples[name][0].includes(keyword(query)))) : []
  const exact = keyword(query)
  if (exact) {
    const priority = (row: {names: string[], methods: string[], blocked: string[]}) => Number(
      row.names.some(n => n.toLowerCase() === exact) || [...row.methods, ...row.blocked].some(m =>
        m.toLowerCase() === exact || m.split('.')[1].toLowerCase() === exact))
    for (const section of groups) section.rows.sort((a, b) => priority(b) - priority(a))
    groups.sort((a, b) => priority(b.rows[0]) - priority(a.rows[0]))
  }
  return { groups, platformRows }
}

function PlatformExample({ name }: { name: string }) {
  const [title] = externalExamples[name]
  return <View className='demo-entry' hoverStyle={{ backgroundColor: '#f3f7ff' }}
    onClick={() => Taro.navigateTo({ url: '/playground/pages/demos/example?external=' + name })}>
    <View style={{ flex: 1 }}>
      <Text className='demo-entry-title'>{title}</Text>
      <Text className='demo-list'>{name}</Text>
    </View>
    <Glyph name='next' size={15} color='#7184a2' />
  </View>
}
const sections: LabKind[] = ['SDK 实测', '环境查询', '宿主回调']

export { destination }

export function Library({ isAPI, compact = false, autoFocus = false, children }: PropsWithChildren<{ isAPI: boolean, compact?: boolean, autoFocus?: boolean }>) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('全部')
  const [opened, setOpened] = useState('')
  const [focused, setFocused] = useState(false)
  const { groups, platformRows } = search(isAPI, query, filter)
  const searching = !!query.trim()
  const showRows = searching || filter === '宿主预留'
  const extra = groups.find(s => s.title === '红糖扩展')?.count || 0
  const total = groups.reduce((n, s) => n + s.count, 0) - extra
  const methods = groups.flatMap(s => s.rows).reduce((n, r) => n + r.methods.length, 0)
  const blocked = groups.flatMap(s => s.rows).reduce((n, r) => n + r.blocked.length, 0)
  const count = total + platformRows.length
  const hasResults = !!(count || methods || blocked || extra)
  function reset() {
    setQuery('')
    setFilter('全部')
    setOpened('')
  }
  return <>
    {!compact && !searching && !focused && <View className='library-heading'>
      <View style={{ flex: 1 }}>
        <Text className='library-name'>{isAPI ? '接口示例' : '组件示例'}</Text>
        <Text className='kit-detail'>{isAPI ? '调用接口，查看数据与回调' : '体验组件样式、属性与事件'}</Text>
      </View>
      <Badge icon={isAPI ? 'api' : 'component'} tone={isAPI ? 1 : 0} />
    </View>}
    <View className='demo-search' style={focused ? {borderColor:'#4262d7'} : {}}>
      <Glyph name='search' color='#637395' />
      <Input {...identifierInput} className='demo-query' confirmType='search' focus={autoFocus} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} value={query} onInput={e => setQuery(e.detail.value)}
        placeholderStyle='color:#657998;' placeholder={isAPI ? '搜索 wx.、Taro.、方法名或功能' : '搜索组件名或功能，如手势'} />
      {!!query && <View className='demo-clear' onClick={() => setQuery('')}><Glyph name='close' size={18} color='#586987' /></View>}
    </View>

    <View className='demo-filters'>
      {(isAPI ? filters : ['全部', '宿主预留']).map(name => <View key={name}
        className={filter === name ? 'demo-choice-active' : 'demo-choice'}
        onClick={() => { setFilter(name); setOpened('') }}>
        <Text className={filter === name ? 'demo-selected' : 'demo-option'}>{name === '微信 Wx' ? '微信' : name === 'Taro 微信端' ? 'Taro' : name}</Text>
      </View>)}
    </View>
    {isAPI && filter === '全部' && !searching && !focused &&
      <View style={{marginTop: 16}}><DeviceShortcuts /></View>}
    {hasResults && <>
      <View className='library-section'>
        <Text className='library-title'>{searching ? '搜索结果' : filter === '全部' ? (isAPI ? '接口分类' : '组件分类') : filter}</Text>
        <Text className='library-total'>{filter === '平台差异' ? platformRows.length + ' 项' :
          [count && count + (isAPI ? ' 个接口与 Hooks' : ' 个组件'), methods && methods + ' 个方法'].filter(Boolean).join('  ·  ')}</Text>
      </View>
      {!!(extra || blocked || (platformRows.length && filter !== '平台差异')) &&
        <Text className='library-sub'>{[extra && extra + ' 个扩展', filter !== '平台差异' && platformRows.length > 0 && platformRows.length + ' 项平台差异',
          blocked && blocked + ' 个暂不支持'].filter(Boolean).join('   ·   ')}</Text>}
    </>}
    {!hasResults && <View className='library-empty'>
      <Badge icon='search' />
      <Text className='library-title'>没有匹配的示例</Text>
      <Text className='kit-detail'>{filter !== '全部' ? '切换到全部平台，或缩短关键词' : isAPI ? '试试方法名或功能，如 readFile、蓝牙' : '试试组件名或功能，如 Swiper、表单'}</Text>
      <View className='library-reset' onClick={reset}><Text className='demo-selected'>清空搜索和筛选</Text></View>
    </View>}
    {filter === '宿主预留' && <Text className='demo-hint'>以下同名入口由宿主按需启用。部分方法可通过 SDK 运行，不会提交真实交易或认证。</Text>}
    {groups.map(({ title, rows, count, index }) => {
      const expanded = showRows || opened === title
      const preview = [...new Set(rows.map(r => r.group.title.split(/[、与]/)[0]))].slice(0, 2)
      return <View className='demo-group' key={title}>
        <View className='kit-row' style={expanded ? { backgroundColor: '#f9fbff' } : {}} hoverStyle={{ backgroundColor: '#edf3ff' }}
          onClick={() => { if (!showRows) setOpened(expanded ? '' : title) }}>
          <Badge icon={icons[title]} tone={index} />
          <View className='demo-group-heading'>
            <View style={{ flex: 1 }}>
              <Text className='kit-name'>{title}</Text>
              {!expanded && <Text className='kit-detail'>{preview.join('  ·  ')}{rows.length > 2 ? ' 等' : ''}</Text>}
            </View>
            <View className='library-count'><Text className='demo-count'>{count || rows.reduce((n, row) => n + row.methods.length + row.blocked.length, 0)}</Text></View>
            {!showRows && <Glyph name={expanded ? 'down' : 'next'} size={15} color='#7184a2' />}
          </View>
        </View>
        {expanded && rows.map(({group, names, methods, blocked}) =>
          <View key={group.title} className='demo-entry' hoverStyle={{backgroundColor:'#f3f7ff'}}
            onClick={() => {
              const task = group.panel === 'http' && searching
                ? methods[0]?.split('.')[0] || (names[0] === 'uploadFile' || query.includes('上传') ? 'UploadTask'
                  : names[0] === 'downloadFile' || query.includes('下载') ? 'DownloadTask' : '')
                : ''
              const target = group.panel && searching && [...names, ...methods].find(item =>
                [item, item.split('.')[1]].some(part => part?.toLowerCase() === keyword(query)))
              Taro.navigateTo({ url: destination(group) + (task ? '&task=' + task : '') + (target ? '&target=' + encodeURIComponent(target) : '') })
            }}>
            <View style={{flex:1}}>
              <Text className='demo-entry-title'>{group.title}</Text>
              {!!names.length && <Text className='demo-list'>{names.slice(0, 3).join('  ·  ')}{names.length > 3 ? '  等 ' + names.length + ' 项' : ''}</Text>}
              {!!methods.length && <Text className='demo-methods'>
                {searching && methods.length <= 4 ? methods.join('  ·  ') : (group.focus === 'nfc' ? 'NFCAdapter 与标签技术' : group.panel === 'http' ? '请求与传输任务' : methods[0].split('.')[0]) + ' · ' + methods.length + ' 个方法'}
              </Text>}
              {!!blocked.length && <Text className='library-blocked'>暂不支持 · {searching && blocked.length <= 3 ? blocked.join('  ·  ') : blocked.length + ' 个方法'}</Text>}
            </View>
            <Glyph name='next' size={15} color='#8591ae' />
          </View>)}
      </View>
    })}
    {!!platformRows.length && <>
      {sections.map(kind => {
        const names = platformRows.filter(name => externalExamples[name][2] === kind)
        if (!names.length) return null
        return <View key={kind}>
          <Section title={kind} note={names.length + ' 项'} />
          <View className='demo-group'>{names.map(name => <PlatformExample key={name} name={name} />)}</View>
        </View>
      })}
    </>}
    {!searching && !focused && filter === '全部' && children}
  </>
}

export default function Directory() {
  const { kind, search } = useRouter().params
  return <View className='kit-page'><Library isAPI={kind === 'api'} compact autoFocus={search === '1'} /></View>
}
