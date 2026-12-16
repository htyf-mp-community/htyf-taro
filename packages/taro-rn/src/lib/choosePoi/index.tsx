import React, { useEffect, useRef, useState } from 'react'
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import RootSiblings from 'react-native-root-siblings'
import { getApp, onAppHide, offAppHide } from '@htyf-mp/taro-runtime-rn'
import { deviceAccess, type DeviceAccess, type DeviceScope } from '../../utils/deviceAccess'
import { invoke } from '../../utils/result'
import { LocalModal } from '../LocalModal'
import { getWindowInfo } from '../getWindowInfo'
import { claimLocation } from '../mapScreen'
import { attribution, type City } from './cities'
import { findCities, findPlaces, selectCity, type Place, type Selection } from './places'

type PickerProps = {
  access?: DeviceAccess
  current: () => boolean
  watch: (scope?: DeviceScope) => void
  select: (result: Selection) => void
  cancel: () => void
}

function Picker ({ access, current, watch, select, cancel }: PickerProps) {
  const [text, setText] = useState('')
  const [places, setPlaces] = useState<Place[]>([])
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const [credits, setCredits] = useState(false)
  const generation = useRef(0)
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const layout = getWindowInfo()
  const query = text.trim()
  const cities = new Map<number, City>()
  for (const { city } of places) cities.set(city[0], city)
  for (const city of findCities(query)) cities.set(city[0], city)

  function stop () {
    generation.current++
    clearTimeout(timeout.current)
    watch()
  }
  useEffect(() => () => {
    generation.current++
    clearTimeout(timeout.current)
  }, [])

  async function run (work: (valid: () => boolean) => Promise<void>, scope?: DeviceScope) {
    stop()
    const attempt = generation.current
    const valid = () => current() && attempt === generation.current
    watch(scope)
    Keyboard.dismiss()
    setPending(true)
    setStatus('正在查找…')
    timeout.current = setTimeout(() => {
      if (!valid()) return
      stop()
      setPending(false)
      setStatus('查找超时，请重试或选择城市')
    }, 20000)
    try {
      await work(valid)
    } catch (error) {
      if (!valid()) return
      const message = String((error as { errMsg?: string })?.errMsg || error)
      setStatus(/auth|permission|deny/i.test(message) ? '未获得定位权限，仍可选择离线城市' : '暂时无法查询此地点，请重试或选择城市')
    } finally {
      if (valid()) {
        clearTimeout(timeout.current)
        setPending(false)
      }
    }
  }

  function search (input?: string) {
    setPlaces([])
    return run(async valid => {
      const choices = await findPlaces(input, access, valid)
      if (!valid()) return
      setPlaces(choices)
      setStatus(choices.length ? '' : '没有匹配的地点，请补充城市、街道或门牌号')
    }, input === undefined ? 'scope.userLocation' : Platform.OS === 'android' ? 'scope.userFuzzyLocation' : undefined)
  }

  function cityOnly (city: City) {
    return run(async valid => {
      const result = await selectCity(city, access, valid)
      if (valid()) select(result)
    }, city[4] == null && Platform.OS === 'android' ? 'scope.userFuzzyLocation' : undefined)
  }

  const close = credits ? () => setCredits(false) : cancel
  return <LocalModal visible onRequestClose={close}>
    <KeyboardAvoidingView style={[styles.container, { paddingTop: layout.safeArea?.top ?? 0,
      paddingBottom: Math.max(8, layout.windowHeight - (layout.safeArea?.bottom ?? layout.windowHeight)) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.bar}>
        <Pressable accessibilityRole='button' onPress={close}><Text style={styles.action}>{credits ? '返回' : '取消'}</Text></Pressable>
        <Text style={styles.title} accessibilityRole='header'>{credits ? '城市数据来源' : '选择位置'}</Text>
        <Pressable disabled={credits} accessibilityRole='button' onPress={() => setCredits(true)}>
          <Text style={styles.source}>{credits ? '　　' : '来源'}</Text>
        </Pressable>
      </View>
      {credits ? <ScrollView><Text selectable style={styles.credit}>{attribution}</Text></ScrollView> : <>
        <View style={styles.search}>
          <TextInput value={text} style={styles.input} accessibilityLabel='搜索城市或地点' placeholder='输入城市、地点或详细地址'
            placeholderTextColor='#677379' returnKeyType='search' maxLength={120} autoCorrect={false}
            onChangeText={value => {
              stop()
              setText(value)
              setPlaces([])
              setStatus('')
              setPending(false)
            }} onSubmitEditing={() => { if (query && !pending) void search(query) }} />
          <Pressable accessibilityRole='button' disabled={!query || pending} onPress={() => search(query)}>
            <Text style={[styles.action, (!query || pending) && styles.disabled]}>查地点</Text>
          </Pressable>
        </View>
        <FlatList keyboardShouldPersistTaps='handled' data={Array.from(cities.values())} keyExtractor={city => String(city[0])}
          ListHeaderComponent={<View>
            <Pressable accessibilityRole='button' disabled={pending} style={styles.row} onPress={() => search()}>
              <Text style={styles.locate}>使用当前位置</Text>
              <Text style={styles.subtitle}>定位后，点选地点或只提供城市</Text>
            </Pressable>
            {!!status && <Text accessibilityLiveRegion='polite' style={styles.status}>{status}</Text>}
            {!!places.length && <Text accessibilityRole='header' style={styles.section}>精确地点</Text>}
            {places.map(({ result }, index) => <Pressable key={index} accessibilityRole='button' style={styles.row}
              disabled={pending} onPress={() => select(result)}>
              <Text style={styles.primary}>{result.name}</Text>
              <Text style={styles.subtitle}>{result.address}</Text>
            </Pressable>)}
            <Text accessibilityRole='header' style={styles.section}>仅选择城市</Text>
          </View>}
          ListEmptyComponent={<Text style={styles.status}>没有匹配的城市，点「查地点」按地址搜索</Text>}
          renderItem={({ item }) => <Pressable accessibilityRole='button' style={styles.row}
            disabled={pending} onPress={() => cityOnly(item)}>
            <Text style={styles.primary}>{item[1]}</Text>
            <Text style={styles.subtitle}>{item[2]}{item[4] == null ? ' · 需查询系统位置服务' : ''}</Text>
          </Pressable>} />
      </>}
    </KeyboardAvoidingView>
  </LocalModal>
}

export function choosePoi (options: Taro.choosePoi.Option = {}) {
  return invoke<Selection>('choosePoi', options, () => new Promise<Selection>((resolve, reject) => {
    const declared = getApp()?.config?.requiredPrivateInfos
    if (!Array.isArray(declared) || !declared.includes('choosePoi')) {
      throw Error('choosePoi must be declared in requiredPrivateInfos')
    }
    const access = deviceAccess()
    let active = true
    let sibling: RootSiblings | undefined
    let unsubscribe: (() => void) | undefined
    function finish () {
      if (!active) return false
      active = false
      release()
      offAppHide(cancel)
      unsubscribe?.()
      sibling?.destroy()
      return true
    }
    function fail (reason: Error) { if (finish()) reject(reason) }
    function cancel () { fail(Error('cancel')) }
    const release = claimLocation(cancel)
    onAppHide(cancel)
    const watch = (scope?: DeviceScope) => {
      unsubscribe?.()
      unsubscribe = scope && access?.subscribe(scope, allowed => { if (!allowed) fail(Error('auth deny')) })
    }
    async function open () {
      await access?.privacy?.('choosePoi')
      if (!active) return
      sibling = new RootSiblings(<Picker access={access} current={() => active} cancel={cancel} watch={watch}
        select={result => { if (finish()) resolve(result) }} />)
    }
    void open().catch(fail)
  }))
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  title: { fontWeight: '600', color: '#152022', fontSize: 17 },
  action: { fontSize: 16, fontWeight: '600', color: '#116443', paddingVertical: 14 },
  disabled: { color: '#8b9492' },
  source: { fontSize: 14, color: '#566464', paddingVertical: 16 },
  credit: { margin: 16, fontSize: 14, color: '#263532', lineHeight: 21 },
  search: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 },
  input: { flex: 1, height: 44, paddingHorizontal: 12, borderRadius: 9, fontSize: 16, color: '#1c2628', backgroundColor: '#f0f3f4' },
  row: { paddingVertical: 12, paddingRight: 16, marginLeft: 16, borderBottomColor: '#dce4e0', borderBottomWidth: StyleSheet.hairlineWidth },
  primary: { fontSize: 16, color: '#1c2628' },
  locate: { fontSize: 16, color: '#116443', fontWeight: '600' },
  subtitle: { marginTop: 4, fontSize: 13, color: '#566464' },
  section: { paddingHorizontal: 16, paddingVertical: 9, backgroundColor: '#f3f6f5', color: '#45564f', fontSize: 13, fontWeight: '600' },
  status: { padding: 16, color: '#715020' }
})
