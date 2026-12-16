import { useRef, useState } from 'react';
import Taro from '@tarojs/taro';
import { View, Video, Button, Text } from '@tarojs/components';
import { hadlePermissionsDeny } from '../../../../utils/index'

import LivePanel from './LivePanel'
import PushPanel from './PushPanel'
import DirectPanel from './DirectPanel'
import VoipPanel from './VoipPanel'
import "./index.scss";

const path = "https://wos2.58cdn.com.cn/DeFazYxWvDti/frsupload/6820cfd5e0346eac050e7c3f0df78f65.mp4";

/**
 * 媒体-视频
 * @returns 
 */
const Index = () => {
  const videoContext = useRef<any>({});

  const [filePath, setFilePage] = useState(path);

  const [original, setOriginal] = useState('')
  const [compressing, setCompressing] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [cover, setCover] = useState('')
  const edit = async () => {
    if (compressing || sharing || !original) return
    videoContext.current.pause?.()
    setCompressing(true)
    try {
      const clip = await Taro.openVideoEditor({ filePath: original })
      setCover(clip.tempThumbPath)
      setFilePage(clip.tempFilePath)
      setStatus(`已剪辑，${(clip.duration / 1000).toFixed(2)} 秒，${clip.size} 字节`)
    } catch (error) {
      const message = (error as { errMsg: string }).errMsg
      setStatus(message === 'openVideoEditor:fail cancel' ? '已取消剪辑' : message)
    } finally {
      setCompressing(false)
    }
  }
  const compress = async (custom: boolean) => {
    if (compressing || sharing || !original) return
    setCompressing(true)
    setStatus('正在压缩视频')
    try {
      const result = custom
        ? await Taro.compressVideo({ src: original, resolution: 0.5, fps: 15, bitrate: 400 })
        : await Taro.compressVideo({ src: original, quality: 'medium' })
      setCover('')
      setFilePage(result.tempFilePath)
      setStatus('已压缩，' + Number(result.size).toFixed(1) + ' kB')
    } catch (error) {
      setStatus((error as { errMsg: string }).errMsg)
    } finally { setCompressing(false) }
  }
  const [status, setStatus] = useState('')
  const sendVideo = async (favorite: boolean) => {
    if (sharing || filePath === path) return
    setSharing(true)
    try {
      if (favorite) await Taro.addVideoToFavorites({ videoPath: filePath })
      else await Taro.shareVideoMessage({ videoPath: filePath })
      setStatus('已完成所选操作')
    } catch (error) {
      setStatus((error as { errMsg: string }).errMsg)
    } finally {
      setSharing(false)
    }
  }

  const _onLoadedMetaData = () => {}

  const _chooseVideo = () => {
    Taro.chooseVideo({
      sourceType: ['album', 'camera'],
      maxDuration: 60,
      camera: 'back',
      compressed: false,
    }).then((res: any) => {
      setStatus('')
      setOriginal(res.tempFilePath)
      setCover('')
      setFilePage(res.tempFilePath);
    }).catch(err => {
      if (err.errMsg === 'Permissions denied!') {
        hadlePermissionsDeny({
          perssionText: '相机或照片'
        })
      }
    })
  }

  const _requestFullScreen = () => {
    videoContext.current.requestFullScreen({});
  }

  const _play = () => {
    videoContext.current.play();
  }
  const _pause = () => {
    videoContext.current.pause();
  }
  const _stop = () => {
    videoContext.current.stop();
  }

  return (
    <View className='api-page'>
      <Video
        id="video"
        className='preview'
        onLoadedMetaData={_onLoadedMetaData}
        src={filePath}
        poster={cover}
        controls
        pictureInPictureMode="push"
        autoplay
        initialTime={0}
        loop={false}
        muted={false}
        // @ts-ignore
        onLoad={() => {
          videoContext.current = Taro.createVideoContext("video");
        }}
      ></Video>
      <View className='api-page-body'>
        <Button
          type="primary"
          className="api-page-btn-success"
          disabled={sharing || compressing}
          onClick={_chooseVideo}
        >Taro.chooseVideo</Button>
        {Taro.canIUse('openVideoEditor') &&
          <Button disabled={!original || sharing || compressing} onClick={edit}>剪辑本地视频</Button>}
        {Taro.canIUse('compressVideo') && <>
          <Button disabled={!original || sharing || compressing} onClick={() => compress(false)}>压缩视频（中等质量）</Button>
          <Button disabled={!original || sharing || compressing} onClick={() => compress(true)}>压缩视频（半分辨率）</Button>
        </>}
        {(Taro.canIUse('compressVideo') || Taro.canIUse('openVideoEditor')) &&
          <Button disabled={filePath === original || !original || sharing || compressing}
            onClick={() => { setCover(''); setFilePage(original); setStatus('已切回原视频') }}>查看原视频</Button>}
        <Button className='api-page-btn-success' disabled={compressing || sharing || filePath === path || !Taro.canIUse('shareVideoMessage')}
          onClick={() => sendVideo(false)}>Taro.shareVideoMessage</Button>
        <Button className='api-page-btn-success' disabled={compressing || sharing || filePath === path || !Taro.canIUse('addVideoToFavorites')}
          onClick={() => sendVideo(true)}>Taro.addVideoToFavorites</Button>
        <Text>{filePath === path ? '请先选择本地视频' : status}</Text>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={_requestFullScreen}
        >Taro.requestFullScreen</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={_play}
        >Taro.play</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={_pause}
        >Taro.pause</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={_stop}
        >Taro.stop</Button>
        <LivePanel />
        <PushPanel />
        <DirectPanel />
        <VoipPanel />
      </View>
    </View>
  )
}

export default Index;
