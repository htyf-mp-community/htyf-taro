import { Image, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import githubIcon from '../../../assets/iconpark/github.png'
import './insignia.scss'

type Props = { github: string, title?: string, rn?: boolean, h5?: boolean, weapp?: boolean }

export default function Insignia({ github, title = 'GitHub', rn = true, h5 = true, weapp = true }: Props) {
  return <View className='insignia-container' style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <Image src={githubIcon} className='insignia-img' onClick={() => Taro.showModal({
      title, content: github, confirmText: '复制链接',
      success: result => { if (result.confirm) Taro.setClipboardData({ data: github }) }
    })} />
    <Text>{[rn && 'RN', h5 && 'Web', weapp && '微信小程序'].filter(Boolean).join(' · ')}</Text>
  </View>
}
