import React, { useState } from 'react'
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import RootSiblings from 'react-native-root-siblings'
import { PreviewVideo } from '@htyf-mp/taro-runtime-rn'
import { invoke } from '../utils/result'
import { LocalModal } from './LocalModal'
import { isBufferURL } from './bufferURL'
import { downloadFile, files, getFileSystemManager, resolveImage } from './file'
import { showActionSheet } from './showActionSheet'
import { saveImageToPhotosAlbum } from './saveImageToPhotosAlbum'
import { saveVideoToPhotosAlbum } from './saveVideoToPhotosAlbum'

type Source = Taro.previewMedia.Sources
function uri (url: string, video = false) {
  if (typeof url !== 'string' || !url.trim()) throw new Error('invalid source')
  if (/^https?:\/\/[^/\s]+/i.test(url)) return url
  if (isBufferURL(url)) {
    if (video) throw new Error('video requires a file or network URL')
    return resolveImage(url)
  }
  if (/^(?:file:|content:|wxfile:)\/\//.test(url)) {
    getFileSystemManager().accessSync(url)
    return url.startsWith('wxfile:') ? files().uploadPath(url) : url
  }
  throw new Error('unsupported media source')
}

export function mediaItems (opts: Taro.previewMedia.Option) {
  if (!Array.isArray(opts?.sources) || !opts.sources.length) throw new Error('invalid sources')
  const { current = 0, showmenu = true } = opts
  if (!Number.isInteger(current) || current < 0 || current >= opts.sources.length) throw new Error('invalid current')
  const items = opts.sources.map(item => {
    if (!item || (item.type !== undefined && item.type !== 'image' && item.type !== 'video')) throw new Error('invalid source type')
    const type = item.type ?? 'image'
    return { type, url: uri(item.url, type === 'video'), poster: type === 'video' && item.poster ? uri(item.poster) : undefined }
  })
  return { items, current, showmenu }
}

let active: { destroy: () => void } | undefined
export function closeMedia () {
  const modal = active
  active = undefined
  modal?.destroy()
}

async function menu (item: Source, live: () => boolean) {
  const video = item.type === 'video'
  try {
    const choice = await showActionSheet({ itemList: [video ? '保存视频到相册' : '保存图片到相册'] })
    if (choice.tapIndex !== 0 || !live()) return
  } catch { return }
  let temp: string | undefined
  try {
    let filePath = item.url
    if (/^https?:/i.test(filePath)) {
      const result = await downloadFile({ url: filePath })
      temp = result.tempFilePath
      if (result.statusCode < 200 || result.statusCode >= 300) throw new Error('download failed')
      filePath = temp
    } else if (filePath.startsWith('data:image/')) {
      const ext = filePath.slice(11, filePath.indexOf(';'))
      temp = files().downloadPath('wxfile://tmp/preview-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext)
      getFileSystemManager().writeFileSync(temp, filePath.slice(filePath.indexOf(',') + 1), 'base64')
      filePath = temp
    }
    if (!live()) return
    if (video) await saveVideoToPhotosAlbum({ filePath })
    else await saveImageToPhotosAlbum({ filePath })
    if (live()) Alert.alert('已保存到相册')
  } catch {
    if (live()) Alert.alert('保存失败')
  } finally {
    if (temp) {
      try { getFileSystemManager().unlinkSync(temp) } catch {}
    }
  }
}

type GalleryProps = ReturnType<typeof mediaItems> & { close: () => void, live: () => boolean }
function Gallery ({ items, current, showmenu, close, live }: GalleryProps) {
  const { width, height } = useWindowDimensions()
  const [index, setIndex] = useState(current)
  const [playing, setPlaying] = useState<number>()
  const [errors, setErrors] = useState<number[]>([])
  const showMenu = () => { void menu(items[index], live) }
  const frame = { width, height }
  return <LocalModal visible style={styles.mask} onRequestClose={close}>
    <FlatList horizontal pagingEnabled showsHorizontalScrollIndicator={false} key={width} data={items}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      initialScrollIndex={index} keyExtractor={(_, i) => String(i)}
      onMomentumScrollEnd={e => {
        const next = Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)))
        if (next !== index) setPlaying(undefined)
        setIndex(next)
      }}
      renderItem={({ item, index: i }) => {
        const fail = () => setErrors(previous => [...previous, i])
        const cover = item.type === 'video' && !!item.poster && playing !== i
        return <Pressable style={[frame, styles.center]} onLongPress={showmenu ? showMenu : undefined}
          accessibilityRole={cover ? 'button' : undefined} accessibilityLabel={cover ? '播放视频' : undefined}
          onPress={item.type === 'image' ? close : cover ? () => setPlaying(i) : undefined}>
          {errors.includes(i) ? <Text style={styles.text}>加载失败</Text>
            : item.type === 'video' && i === index && !cover
              ? <PreviewVideo src={item.url} controls autoplay={playing === i} showCenterPlayBtn={false}
                  objectFit='contain' style={frame} onError={fail} />
              : item.type === 'image' || item.poster
                ? <Image source={{ uri: item.type === 'image' ? item.url : item.poster }} resizeMode='contain'
                    onError={item.type === 'image' ? fail : undefined} style={frame} /> : null}
          {cover && !errors.includes(i) && <View pointerEvents='none' style={[styles.play, styles.center]}>
            <View style={styles.triangle} />
          </View>}
        </Pressable>
      }} />
    <View style={styles.header}>
      <Pressable accessibilityRole='button' hitSlop={12} onPress={close}><Text style={styles.text}>关闭</Text></Pressable>
      <Text style={styles.text}>{index + 1} / {items.length}</Text>
      {showmenu ? <Pressable accessibilityRole='button' hitSlop={12} onPress={showMenu}>
        <Text style={styles.text}>更多</Text>
      </Pressable> : <View style={{ width: 32 }} />}
    </View>
  </LocalModal>
}
const styles = StyleSheet.create({
  mask: { backgroundColor: '#000' },
  play: { position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: '#0009',
    borderWidth: 1.5, borderColor: '#fff' },
  triangle: { marginLeft: 5, borderLeftWidth: 20, borderLeftColor: '#fff', borderTopWidth: 12, borderBottomWidth: 12,
    borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  center: { justifyContent: 'center', alignItems: 'center' },
  text: { color: '#fff', fontSize: 16 },
  header: { position: 'absolute', top: 58, left: 12, right: 12, padding: 12, backgroundColor: '#0007',
    flexDirection: 'row', justifyContent: 'space-between' }
})

export function previewMedia (opts: Taro.previewMedia.Option) {
  return invoke('previewMedia', opts, () => {
    const config = mediaItems(opts)
    closeMedia()
    const live = () => active === sibling
    const close = () => { if (live()) closeMedia() }
    const sibling = new RootSiblings(<Gallery {...config} live={live} close={close} />)
    active = sibling
    return {}
  })
}
