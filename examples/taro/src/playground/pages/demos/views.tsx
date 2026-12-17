import { useState } from 'react'
import Taro from '@tarojs/taro'
import {
  View, Text, Button, Input, Image, ScrollView, ListView, ListBuilder, GridView, GridBuilder,
  StickySection, StickyHeader, DraggableSheet, Block, CustomWrapper, Span, PageMeta, NavigationBar,
  MatchMedia, RootPortal, CoverView, CoverImage, KeyboardAccessory, Editor, Canvas, Snapshot, WebView
} from '@tarojs/components'
import logo from '../../assets/iconpark/components_selected.png'
import { Action, Actions, Control, confirmAction, Field, Hint, https } from './shared'
import './index.scss'

export function Lists() {
  const [columns, setColumns] = useState(2)
  const cells = ['蓝莓', '草莓', '葡萄', '香蕉', '苹果', '柠檬']
  const rows = Array.from({ length: 16 }, (_, i) => '第 ' + (i + 1) + ' 行')
  const cell = (s: string) => <View style={{ paddingLeft: 3, paddingRight: 3 }} key={s}>
    <Text className='demo-output'>{s}</Text>
  </View>
  return <>
    <Button onClick={() => setColumns(columns === 2 ? 3 : 2)}>切换列数 · 当前 {columns} 列</Button>
    <Hint>GridView</Hint>
    <GridView type='aligned' crossAxisCount={columns}>{cells.map(cell)}</GridView>
    <Hint>GridBuilder</Hint>
    <GridBuilder type='masonry' list={cells} crossAxisCount={columns} crossAxisGap={6}>
      {cells.map(cell)}
    </GridBuilder>
    <Hint>在下方列表内滑动，查看分组吸顶效果</Hint>
    <ScrollView scrollY style={{ height: 290 }}>
      <StickySection>
        <StickyHeader><View style={{ backgroundColor: '#284d89', padding: 10 }}><Text style={{ color: 'white' }}>ListView</Text></View></StickyHeader>
        <ListView>{rows.map(cell)}</ListView>
      </StickySection>
      <StickySection>
        <StickyHeader><View style={{ backgroundColor: '#176350', padding: 10 }}><Text style={{ color: 'white' }}>ListBuilder</Text></View></StickyHeader>
        <ListBuilder list={rows} type='dynamic'>{rows.map(cell)}</ListBuilder>
      </StickySection>
    </ScrollView>
  </>
}

export function Sheet() {
  return <>
    <Hint>上下拖动蓝色面板，在三个高度停靠。</Hint>
    <View style={{ height: 360, backgroundColor: '#e3edff' }}>
      <DraggableSheet minChildSize={0.25} initialChildSize={0.5} maxChildSize={1} snap snapSizes={[0.5]}>
        <View style={{ flex: 1, backgroundColor: '#3468b8', alignItems: 'center', padding: 12 }}>
          <Text style={{ color: 'white' }}>━━━</Text>
          <Text style={{ color: 'white', marginTop: 12 }}>拖动查看全部内容</Text>
          <Text style={{ color: 'white', marginTop: 148 }}>已展开 · 向下拖动收起</Text>
        </View>
      </DraggableSheet>
    </View>
  </>
}

export function Layout() {
  const [dark, setDark] = useState(false)
  const [overlay, show] = useState(false)
  return <>
    <PageMeta backgroundColor={dark ? '#233957' : '#f4f6fa'}>
      <NavigationBar title={dark ? '深色导航' : '浅色导航'} frontColor={dark ? '#ffffff' : '#000000'}
        backgroundColor={dark ? '#233957' : '#ffffff'} />
    </PageMeta>
    <Block>
      <CustomWrapper>
        <CoverView className='demo-card'>
          <CoverImage src={logo} style={{ height: 36, width: 36 }} />
          <Text>这段 <Span style={{ color: '#3468b8' }}>蓝色文字</Span> 是行内内容。</Text>
        </CoverView>
      </CustomWrapper>
      <MatchMedia minWidth={375}><Hint>当前宽度 ≥ 375</Hint></MatchMedia>
      <MatchMedia maxWidth={374}><Hint>当前宽度小于 375</Hint></MatchMedia>
    </Block>
    <Button onClick={() => setDark(!dark)}>切换导航栏配色</Button>
    <Button onClick={() => show(true)}>显示全局浮层</Button>
    {overlay && <RootPortal>
      <View style={{ position: 'absolute', left: 28, right: 28, top: 200, backgroundColor: '#20375b', padding: 24 }}>
        <Text style={{ color: 'white', marginBottom: 16 }}>RootPortal · 页面上层内容</Text>
        <Button onClick={() => show(false)}>关闭浮层</Button>
      </View>
    </RootPortal>}
  </>
}

export function EditorDemo() {
  const [content, setContent] = useState('')
  const [range, setRange] = useState('')
  const [editor, attach] = useState<Taro.EditorContext>()
  const [notice, report] = useState('等待编辑器就绪')
  const [busy, setBusy] = useState(false)
  const supported = Taro.canIUse('editor') && Taro.canIUse('createSelectorQuery')
  function ready() {
    Taro.createSelectorQuery().select('#demo-editor').context(res => {
      const ctx = res?.context as Taro.EditorContext | undefined
      attach(ctx)
      report(ctx ? '编辑器已就绪' : '未能取得编辑器上下文')
    }).exec()
  }

  function button(label: string, name: keyof Taro.EditorContext, run: (ctx: Taro.EditorContext) => unknown, allowed = true) {
    return <Control label={label} disabled={!allowed || !editor?.[name] || busy} run={async () => {
      if (!editor) return
      setBusy(true)
      try {
        const result = await run(editor)
        const text = (result as { text?: string })?.text
        report(typeof result === 'string' ? result : label + (text !== undefined ? ' · ' + (text.trim().slice(0, 300) || '无文字') : ' · 已调用'))
      } catch (error) {
        report((error as TaroGeneral.CallbackResult).errMsg || String(error))
      } finally { setBusy(false) }
    }} />
  }
  async function selection() {
    try {
      const { start, end } = await Taro.getSelectedTextRange({})
      setRange(`选区 ${start} 到 ${end}`)
    } catch { setRange('请在输入框内选择文字') }
  }
  return <>
    <Hint>选中文字后点键盘上方的按钮</Hint>
    <Input className='demo-input' value='红糖云服 Taro Playground'>
      <KeyboardAccessory><Button onClick={selection}>读取选区</Button></KeyboardAccessory>
    </Input>
    <Text>{range}</Text>
    <View className='demo-card'>
      <Text className='demo-link'>富文本 · EditorContext</Text>
      {supported && <Editor id='demo-editor' style={{ height: 180, backgroundColor: 'white' }} placeholder='输入或选中文字'
        onReady={ready} onInput={e => setContent(e.detail.text)} />}
      <Text className='demo-output' selectable>{supported ? notice : '宿主缺少编辑器或节点查询能力。'} · {content.trim().length} 字</Text>
      <Hint>{!editor ? '编辑器就绪后可以操作。' : '先输入或选中一段文字，再试用格式和选区。灰色操作需要对应的宿主方法。'}</Hint>
      <View className='demo-controls'>
        {button('插入示例文字', 'insertText', ctx => new Promise((success, fail) => ctx.insertText({ text: '你好，红糖云服！', success, fail })))}
        {button('插入分隔线', 'insertDivider', ctx => new Promise((success, fail) => ctx.insertDivider({ success, fail })))}
        {button('插入图片', 'insertImage', async ctx => {
          const result = await Taro.chooseImage({ count: 1, sourceType: ['album'], sizeType: ['compressed'] })
          const src = result.tempFilePaths[0]
          if (!src) return '未选择图片'
          return new Promise((success, fail) => ctx.insertImage({ src, width: '160px', success, fail }))
        }, Taro.canIUse('chooseImage'))}
        {button('文字变蓝', 'format', ctx => ctx.format('color', '#3158d5'))}
        {button('移除格式', 'removeFormat', ctx => new Promise((success, fail) => ctx.removeFormat({ success, fail })))}
        {button('读取选区', 'getSelectionText', ctx => new Promise((success, fail) => ctx.getSelectionText({ success, fail })))}
        {button('撤销', 'undo', ctx => new Promise((success, fail) => ctx.undo({ success, fail })))}
        {button('重做', 'redo', ctx => new Promise((success, fail) => ctx.redo({ success, fail })))}
        {button('读取内容', 'getContents', ctx => new Promise((success, fail) => ctx.getContents({ success, fail })))}
        {button('设置示例内容', 'setContents', async ctx => {
          if (!await confirmAction('替换本页全部内容并重置撤销记录？')) return '已取消'
          return new Promise((success, fail) => ctx.setContents({ html: '<p><strong>红糖云服</strong> · 富文本编辑</p>', success, fail }))
        })}
        {button('滚动到光标', 'scrollIntoView', ctx => ctx.scrollIntoView())}
        {button('收起键盘', 'blur', ctx => new Promise((success, fail) => ctx.blur({ success, fail })))}
        {button('清空内容', 'clear', async ctx => {
          if (!await confirmAction('清空本页富文本内容？')) return '已取消'
          return new Promise((success, fail) => ctx.clear({ success, fail }))
        })}
      </View>
      {!Taro.canIUse('chooseImage') && <Hint>当前宿主未提供相册选图，无法插入本地图片。</Hint>}
    </View>
  </>
}

export function CanvasDemo() {
  const [image, preview] = useState('')
  const canvasId = 'art'
  return <>
    <Snapshot id='card' mode='view'>
      <View style={{ backgroundColor: 'white', padding: 10 }}>
        <Text>红糖云服 · 画布</Text>
        <Canvas canvasId={canvasId} id={canvasId} style={{ width: 260, height: 150 }} />
      </View>
    </Snapshot>
    {!!image && <Image src={image} mode='aspectFit' style={{ width: 218, height: 136 }} />}
    <Actions items={{
      '绘制圆形与背景': () => {
        const ctx = Taro.createCanvasContext(canvasId)
        ctx.setFillStyle('#2757a3')
        ctx.fillRect(0, 0, 260, 150)
        ctx.setFillStyle('#ffce68')
        ctx.beginPath()
        ctx.arc(130, 75, 50, 0, 2 * Math.PI)
        ctx.fill()
        ctx.draw()
      },
      '读取左上角 RGBA': async () => Array.from((await Taro.canvasGetImageData({
        canvasId, x: 0, y: 0, width: 1, height: 1
      })).data),
      '写入像素块': () => Taro.canvasPutImageData({
        canvasId, x: 16, y: 16, width: 36, height: 36, data: new Uint8ClampedArray(36 * 36 * 4).fill(255)
      }),
      '离屏绘制并读取': () => {
        const ctx = Taro.createOffscreenCanvas({ type: '2d', width: 16, height: 16 }).getContext('2d') as CanvasRenderingContext2D
        ctx.fillStyle = '#2757a3'
        ctx.fillRect(0, 0, 16, 16)
        return Array.from(ctx.getImageData(0, 0, 1, 1).data)
      },
      '导出画布 PNG': async () => preview((await Taro.canvasToTempFilePath({ canvasId })).tempFilePath),
      '生成卡片快照': () => new Promise((resolve, reject) => {
        Taro.createSelectorQuery().select('#card').node(res => {
          if (!res?.node) return reject(Error('快照节点不可用'))
          res.node.takeSnapshot({ type: 'file', format: 'png' }).then(({ tempFilePath }) => {
            preview(tempFilePath)
            resolve('已生成')
          }, reject)
        }).exec()
      })
    }} />
  </>
}

export function Web() {
  const [url, setUrl] = useState('')
  const [src, open] = useState('')
  const [status, setStatus] = useState('')
  return <>
    <Field label='网页 HTTPS 地址' value={url} change={setUrl} />
    <Action label='加载网页' run={() => open(https(url))} />
    <Action label='在系统浏览器打开' run={() => Taro.openUrl({ url: https(url) })} />
    {!!src && <>
      <Button onClick={() => { open(''); setStatus('') }}>关闭网页</Button>
      <Hint>{status}</Hint>
      <View style={{ height: 390 }}>
        <WebView src={src} onLoad={() => setStatus('已加载')} onError={() => setStatus('加载失败')} />
      </View>
    </>}
  </>
}
