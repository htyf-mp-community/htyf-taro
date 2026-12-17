/*
 * @Author: iChengbo
 * @Date: 2021-07-19 15:54:39
 * @LastEditors: iChengbo
 * @LastEditTime: 2021-08-04 14:57:41
 * @FilePath: /taro-react-native/src/pages/about/index.tsx
 */
import { Component } from 'react'
import Taro from '@tarojs/taro';
import { View, Text } from '@tarojs/components';
import adapter from '@htyf-mp/taro-rn/package.json';
import { dependencies } from '../../../../package.json';
import rnVersion from 'react-native/package.json';
import { isWeb, isRN, loadWeb, loadMini, loadRn } from "../utils/index";
import List from '../components/list/list';
import { Hero, MenuRow, Section } from '../demos/design'
import '../demos/design.scss'
import './index.scss';

const { version: playgroundVersion, platform } = Taro.getSystemInfoSync()
// @ts-ignore
const isHermes = typeof global !== 'undefined' && !!global.HermesInternal;

const linkPrivacy = {
  name: '隐私政策',
  onPress: () => {
    loadWeb({
      url: 'https://api.fang.anjuke.com/wlk/message?id=2049',
      title: '隐私政策',
      right: '下载',
      open: 'https://wos2.58cdn.com.cn/DeFazYxWvDti/frsupload/df70db603b651daa09a31b72f2b1b1f9.pdf'
    })
  },
}

const linkUpdate = {
  name: '版本更新',
  onPress: () => {
    if (isRN && platform === 'ios') {
      // @ts-ignore
      Taro.openUrl({
        url: 'https://apps.apple.com/cn/app/taro-playground/id1576830673'
      });
    } else {
      loadWeb({
        url: 'https://github.com/wuba/taro-playground/releases',
        title: '版本变更',
        certified: isRN
      })
    }
  },
}

const linkSource = {
  name: '项目源码',
  onPress: () => {
    loadWeb({
      url: 'https://github.com/wuba/taro-playground',
      title: '项目源码',
      certified: isRN
    })
  }
}

const linkSite = {
  name: '官方网站',
  onPress: () => {
    loadWeb({
      url: 'https://docs.taro.zone',
      title: '官方网站',
      certified: isRN
    })
  }
}

const linkWeb = {
  name: 'Web 版本',
  onPress: () => {
    loadWeb({
      url: 'https://wuba.github.io/taro-playground/',
      title: 'Web 版本',
      certified: isRN
    })
  }
}

const linkMini = {
  name: '小程序版本',
  onPress: () => {
    loadMini({
      url: 'https://pic3.58cdn.com.cn/nowater/frs/n_v23ec2613515c6458aaa44f01d459cea8b.jpg'
    })
  }
}

const linkRn = {
  name: 'React Native 版本',
  onPress: () => {
    loadRn({
      android: 'https://pic3.58cdn.com.cn/nowater/fangfe/n_v295dd481b6b2f446592350e3187716d03.png',
      ios:'https://pic1.58cdn.com.cn/nowater/fangfe/n_v224532e5560314106b6ab32b0a1534a9d.png',
    })
  }
}

const versionList = isRN ? [linkRn, linkWeb, linkMini, linkUpdate] : isWeb ? [linkRn, linkMini, linkUpdate] : [linkRn, linkWeb, linkUpdate]
const linksList = isRN ? [linkSource, linkSite, linkPrivacy] : [linkSource, linkSite]
export default class Index extends Component<any, any> {
  render() {
    return (
      <View className='kit-page'>
        <Hero title='关于示例' subtitle={isWeb ? 'Taro · Web' : isRN ? 'Taro · React Native' : 'Taro · 微信小程序'} symbol='info' />
        <Section title='当前环境' />
        <View className='kit-card'>
          <MenuRow icon='device' tone={1} title={'Taro ' + dependencies['@tarojs/taro']} last
            subtitle={!isRN ? (isWeb ? 'Web · ' : '微信小程序 · ') + platform : 'React Native ' + rnVersion.version + (isHermes ? ' · Hermes' : '')}
            onClick={() => Taro.navigateTo({ url: '/playground/pages/about/dep' })} />
        </View>
        {isRN && <Text className='kit-detail'>红糖适配器 {adapter.version} · 宿主 {playgroundVersion} · {platform}</Text>}
        <List
          title='Taro Playground 原版'
          data={versionList.map(item => {
            return {
              title: item.name,
            }
          })}
          handleItemClick={ (_data, index) => {
            versionList[index].onPress()
          }}
        />
        <List
          title='相关链接'
          data={linksList.map(item => {
            return {
              title: item.name,
            }
          })}
          handleItemClick={ (_data, index) => {
            linksList[index].onPress()
          }}
        />
      </View>
    )
  }
}
