import { useState } from 'react';
import Taro from '@tarojs/taro';
import { View, Image, Button, Text } from '@tarojs/components';
import './index.scss';

/**
 * 媒体-图片
 * @returns 
 */
const Index = () => {

  const initSource: string = 'https://pic5.58cdn.com.cn/nowater/fangfe/n_v25a185c1657984016926f26af591912c4.jpg';
  const initPaths: string[] = [];

  const [source, setSource] = useState(initSource);
  const [tempFilePaths, setTempFilePath] = useState(initPaths);

  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const isLocal = !!source && !/^https?:/i.test(source)
  const send = async (operation: 'save' | 'share' | 'file' | 'favorite') => {
    if (busy || !isLocal) return
    setBusy(true)
    try {
      if (operation === 'share') await Taro.showShareImageMenu({ path: source })
      if (operation === 'favorite') await Taro.addFileToFavorites({ filePath: source })
      if (operation === 'file') await Taro.shareFileMessage({ filePath: source })
      if (operation === 'save') await Taro.saveImageToPhotosAlbum({ filePath: source })
      setStatus(operation === 'save' ? '已保存到相册' : '已完成所选操作')
    } catch (error) {
      setStatus((error as { errMsg: string }).errMsg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className='api-page'>
      <View className='common-border' style={{ alignItems: 'center' }}>
        <Image src={source} />
      </View>
      <Text>{isLocal ? '可分享或保存这张本地图片' : '请先选择或下载图片'}</Text>
      <Button type='primary' className='api-page-btn-success' disabled={!isLocal || busy}
        onClick={() => send('save')}>Taro.saveImageToPhotosAlbum</Button>
      <Button className='api-page-btn-success' disabled={!isLocal || busy || !Taro.canIUse('showShareImageMenu')}
        onClick={() => send('share')}>Taro.showShareImageMenu</Button>
      <Button className='api-page-btn-success' disabled={!isLocal || busy || !Taro.canIUse('shareFileMessage')}
        onClick={() => send('file')}>Taro.shareFileMessage</Button>
      <Button className='api-page-btn-success' disabled={!isLocal || busy || !Taro.canIUse('addFileToFavorites')}
        onClick={() => send('favorite')}>Taro.addFileToFavorites</Button>
      {!!status && <Text>{status}</Text>}
      <Button
        type="primary"
        className="api-page-btn-success"
        onClick={() => {
          Taro.previewImage({
            current: source,
            urls: [source],
          });
        }}
      >Taro.previewImage</Button>
      <Button
        type="primary"
        className="api-page-btn-success"
        onClick={() => {
          Taro.getImageInfo({
            src: source,
            success: res => {
              Taro.showToast({ title: `width: ${res.width} \n height: ${res.height}`, icon: 'none' });
            },
            fail: err => {
              console.log(err);
            }
          });
        }}
      >Taro.getImageInfo</Button>
      <Button
        type="primary"
        className="api-page-btn-success"
        onClick={() => {
          if (tempFilePaths.length === 0) {
            Taro.showToast({ title: '请先点击 chooseImage 选择图片', icon: 'none' })
          } else {
            Taro.compressImage({
              src: tempFilePaths[0],
              quality: 10,
              success: res => {
                console.log(res.tempFilePath);
                setSource(res.tempFilePath)
              },
              fail: err => {
                console.log(err);
              }
            });
          }
        }}
      >Taro.compressImage</Button>
      <Button
        type="primary"
        className="api-page-btn-success"
        onClick={() => {
          Taro.chooseImage({
            count: 3,
            sourceType: ['album'],
            success: res => {
              setStatus('')
              setTempFilePath(res.tempFilePaths);
              setSource(res.tempFilePaths[0])
            },
            fail: err => {
              console.log(err);
            }
          })
        }}
      >Taro.chooseImage</Button>
      <Button
        type="primary"
        className="api-page-btn-success"
        onClick={() => {
          Taro.downloadFile({
            url: 'https://pic1.58cdn.com.cn/nowater/fangfe/n_v2e36a29a2a50d45fcaa02de3b2bf59919.png',
            success: res => {
              console.log(res);
              if (res.statusCode == 200) {
                Taro.showToast({ title: '下载完成（临时文件）', icon: 'none' });
                setStatus('')
                setSource(res.tempFilePath);
              }
            },
            fail: err => {
              console.log('下载失败：', err);
              Taro.showToast({ title: '下载失败', icon: 'none' });
            }
          });
        }}
      >Taro.downloadFile</Button>
    </View>
  )
}

export default Index;
