import React from 'react'
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native'
import ImageViewer from 'react-native-image-zoom-viewer'
import RootSiblings from 'react-native-root-siblings'

import { hostClient } from '../../utils/host'
import { invoke } from '../../utils/result'
import { downloadFile, resolveImage } from '../file'
import { LocalModal } from '../LocalModal'
import { saveImageToPhotosAlbum } from '../saveImageToPhotosAlbum'

const styles = StyleSheet.create({
  mask: {
    elevation: 1,
    position: 'absolute',
    backgroundColor: '#000000',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0
  }
})

export function previewImage (obj: Taro.previewImage.Option) {
  const api = hostClient()?.taro
  if (api?.previewImage) return api.previewImage(obj)
  return invoke('previewImage', obj, () => {
    const { current = 0, urls } = obj
    if (!Array.isArray(urls) || !urls.length || urls.some(url => typeof url !== 'string' || !url.trim())) {
      throw new Error('invalid urls')
    }
    const index = typeof current === 'number' ? current : urls.indexOf(current)
    if (!Number.isInteger(index) || index < 0 || index >= urls.length) throw new Error('invalid current')
    let sibling: RootSiblings | undefined
    function close () {
      sibling?.destroy()
      sibling = undefined
    }
    async function saveImage (uri: string) {
      try {
        const filePath = /^https?:/i.test(uri) ? (await downloadFile({ url: uri })).tempFilePath : uri
        await saveImageToPhotosAlbum({ filePath })
        Alert.alert('图片保存成功')
      } catch { Alert.alert('图片保存失败') }
    }
    sibling = new RootSiblings(
      <LocalModal visible style={styles.mask} onRequestClose={close}>
        <ImageViewer
          imageUrls={urls.map((item: string) => {
            return {
              url: resolveImage(item),
              props: ''
            }
          })}
          index={index}
          onCancel={close}
          onClick={close}
          onSwipeDown={close}
          onSave={saveImage}
          useNativeDriver={true}
          enableSwipeDown
          menuContext={{
            saveToLocal: '保存图片到相册',
            cancel: '取消'
          }}
          loadingRender={() => {
            return (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={'#999'} />
              </View>
            )
          }}
        />
      </LocalModal>
    )
    return {}
  })
}
