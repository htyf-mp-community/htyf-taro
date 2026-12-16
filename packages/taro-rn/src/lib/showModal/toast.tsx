import React from 'react'
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native'
import RootSiblings from 'react-native-root-siblings'

import { hostClient } from '../../utils/host'
import { invoke } from '../../utils/result'
import errorPng from './error.png'
import successPng from './success.png'

let banner: { view: RootSiblings, loading: boolean, timer?: ReturnType<typeof setTimeout> } | undefined

function dismiss (loading?: boolean) {
  if (!banner || (loading !== undefined && loading !== banner.loading)) return {}
  const previous = banner
  banner = undefined
  clearTimeout(previous.timer)
  previous.view.destroy()
  return {}
}

const styles = StyleSheet.create({
  toastView: {
    width: 76,
    height: 76,
    justifyContent: 'center',
    alignItems: 'center'
  },
  toastIcon: {
    width: 55,
    height: 55
  },
  toastContent: {
    color: '#FFFFFF',
    textAlign: 'center'
  },
  textToastContent: {
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 15,
    paddingRight: 15,
    lineHeight: 20,
    color: '#FFFFFF',
    textAlign: 'center'
  },
  container: {
    zIndex: 10000,
    position: 'absolute',
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center'
  },
  noMaskContainer: {
    zIndex: 10000,
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 180,
    height: 180,
    marginLeft: -90,
    marginTop: -90,
    alignItems: 'center',
    justifyContent: 'center'
  },
  itemView: {
    backgroundColor: '#fff',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.5)'
  },
  grayBlock: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,20,20,0.8)',
    borderRadius: 8,
    flexDirection: 'column'
  },
  textGrayBlock: {
    width: 180,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,20,20,0.8)',
    borderRadius: 8,
    flexDirection: 'column'
  }
})

interface WXLoadingProps {
  title?: string
  mask?: boolean
}

const WXLoading: React.FC<WXLoadingProps> = ({
  title,
  mask
}) => {
  return (
    <View style={mask ? styles.container : styles.noMaskContainer}>
      <View style={styles.grayBlock}>
        <ActivityIndicator
          animating
          style={{ flex: 1 }}
          size='small'
          color='#eee'
        />
        <Text style={{
          paddingTop: 10,
          position: 'absolute',
          bottom: '15%',
          color: 'white',
          fontSize: 15
        }}
        >{title}</Text>
      </View>
    </View>
  )
}

function present (options: Taro.showToast.Option, loading = false) {
  const { title = '', icon = 'success', image, duration = 1500, mask = false } = options
  const isLoading = icon === 'loading'
  const maskStyle = mask ? styles.container : styles.noMaskContainer

  let ToastView

  if (image) {
    ToastView = <View style={maskStyle}>
      <View style={styles.grayBlock}>
        <View style={styles.toastView}>
          <Image source={typeof image === 'string' ? { uri: image } : image} style={styles.toastIcon} />
          <Text style={styles.toastContent}>{title || ''}</Text>
        </View>
      </View>
    </View>
  } else if (isLoading) {
    ToastView = <WXLoading title={title} mask={mask} />
  } else if (icon === 'none') {
    ToastView = <View style={maskStyle}>
      <View style={styles.textGrayBlock}>
        <Text style={styles.textToastContent}>{title || ''}</Text>
      </View>
    </View>
  } else {
    ToastView = <View style={maskStyle}>
      <View style={styles.grayBlock}>
        <View style={styles.toastView}>
          <Image source={icon === 'error' ? errorPng : successPng} style={styles.toastIcon} />
          <Text style={styles.toastContent}>{title || ''}</Text>
        </View>
      </View>
    </View>
  }

  dismiss()
  const view = new RootSiblings(ToastView)
  banner = { view, loading }
  if (duration > 0) banner.timer = setTimeout(() => {
    if (banner?.view === view) dismiss()
  }, duration)
  return {}
}

export function showToast (options: Taro.showToast.Option) {
  const api = hostClient()?.taro
  if (api?.showToast) return api.showToast(options)
  return invoke('showToast', options, () => present(options))
}

export function showLoading (options: Taro.showLoading.Option = { title: '加载中' }) {
  const api = hostClient()?.taro
  if (api?.showLoading) return api.showLoading(options)
  return invoke('showLoading', options, () => present({ ...options, icon: 'loading', duration: 0 }, true))
}

export function hideToast (opts: Taro.hideToast.Option = {}) {
  const api = hostClient()?.taro
  if (api?.hideToast) return api.hideToast(opts)
  return invoke('hideToast', opts, () => dismiss(opts.noConflict ? false : undefined))
}

export function hideLoading (opts: Taro.hideLoading.Option = {}) {
  const api = hostClient()?.taro
  if (api?.hideLoading) return api.hideLoading(opts)
  return invoke('hideLoading', opts, () => dismiss(opts.noConflict ? true : undefined))
}
