import React, { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import RootSiblings from 'react-native-root-siblings'
import { LocationMap } from '@htyf-mp/taro-runtime-rn'
import { reverseGeocodeAsync } from 'expo-location'
import { invoke } from '../utils/result'
import { getLocation } from './getLocation'
import { getWindowInfo } from './getWindowInfo'
import { LocalModal } from './LocalModal'
import { point } from './mapPoint'

type Coordinates = ReturnType<typeof point>
type Selection = Omit<Taro.chooseLocation.SuccessCallbackResult, 'errMsg'>
type ScreenProps = Coordinates & {
  name?: string
  address?: string
  scale?: number
  close: () => void
  accept?: (position: Coordinates) => void
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 52 },
  action: { color: '#12633a', fontSize: 16, fontWeight: '600', paddingVertical: 14 },
  title: { fontSize: 17, color: '#202124', fontWeight: '600', flexShrink: 1 },
  details: { padding: 16, gap: 6 },
  secondary: { color: '#555', fontSize: 14 }
})

function MapScreen ({ latitude, longitude, name, address, scale, close, accept }: ScreenProps) {
  const [selected, setSelected] = useState({ latitude, longitude })
  const [pending, setPending] = useState(false)
  const layout = getWindowInfo()
  return <LocalModal visible onRequestClose={close}>
    <View style={[styles.bar, { paddingTop: layout.safeArea?.top ?? 0 }]}>
      <Pressable onPress={close} accessibilityRole='button'><Text style={styles.action}>{accept ? '取消' : '关闭'}</Text></Pressable>
      <Text style={styles.title} numberOfLines={1}>{accept ? '选择位置' : name || '位置'}</Text>
      {accept ? <Pressable accessibilityRole='button' disabled={pending} onPress={() => {
        setPending(true)
        accept(selected)
      }}><Text style={styles.action}>{pending ? '定位中' : '确定'}</Text></Pressable> : <View style={{ width: 32 }} />}
    </View>
    <LocationMap latitude={latitude} longitude={longitude} scale={scale ?? (accept ? 16 : 18)}
      onClick={accept && !pending ? ({ latitude, longitude }) => setSelected({ latitude, longitude }) : undefined}
      markers={[{ id: 1, ...selected, title: name }]} />
    <View style={[styles.details, { paddingBottom: 16 + Math.max(0, layout.windowHeight - (layout.safeArea?.bottom ?? layout.windowHeight)) }]}>
      {accept ? <Text style={styles.title}>点击地图调整位置</Text> : !!address && <Text style={styles.title}>{address}</Text>}
      <Text style={styles.secondary}>{selected.latitude.toFixed(6)}, {selected.longitude.toFixed(6)}</Text>
    </View>
  </LocalModal>
}

let closeScreen: (() => void) | undefined
export function dismissLocation () { closeScreen?.() }

// A POI list, map picker and read-only map share one modal slot per runtime.
export function claimLocation (cancel: () => void) {
  dismissLocation()
  closeScreen = cancel
  return () => { if (closeScreen === cancel) closeScreen = undefined }
}

export function openLocation (opts: Taro.openLocation.Option) {
  return invoke('openLocation', opts, () => {
    const coordinates = point(opts)
    dismissLocation()
    const sibling = new RootSiblings(<MapScreen {...coordinates} name={opts.name} address={opts.address}
      scale={opts.scale} close={close} />)
    function close () {
      if (closeScreen !== close) return
      closeScreen = undefined
      sibling.destroy()
    }
    closeScreen = close
    return {}
  })
}

export function chooseLocation (opts: Taro.chooseLocation.Option = {}) {
  return invoke<Selection>('chooseLocation', opts, () => new Promise<Selection>((resolve, reject) => {
    dismissLocation()
    let sibling: RootSiblings | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    function finish () {
      if (closeScreen !== cancel) return false
      closeScreen = undefined
      clearTimeout(timer)
      sibling?.destroy()
      return true
    }
    function fail (error: unknown) { if (finish()) reject(error) }
    function cancel () { fail(new Error('cancel')) }
    async function accept (position: Coordinates) {
      const selected = point(position)
      // Reverse geocoding is optional on a device without an address provider.
      const done = (name = '', address = '') => {
        if (finish()) resolve({ ...selected, name, address })
      }
      timer = setTimeout(done, 5000)
      try {
        const [place] = await reverseGeocodeAsync(selected)
        const address = place?.formattedAddress ||
          [place?.region, place?.city, place?.district, place?.street, place?.streetNumber].filter(Boolean).join(' ')
        done(place?.name ?? '', address)
      } catch { done() }
    }
    closeScreen = cancel
    async function start () {
      const initial = opts.latitude == null && opts.longitude == null ? await getLocation({ type: 'gcj02' }) : opts
      if (closeScreen !== cancel) return
      sibling = new RootSiblings(<MapScreen {...point(initial)} close={cancel}
        accept={selected => { void accept(selected).catch(fail) }} />)
    }
    void start().catch(fail)
  }))
}
