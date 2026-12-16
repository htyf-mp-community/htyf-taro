import {
  Camera,
  // @ts-ignore
  CameraView,
  // @ts-ignore
  type BarcodeScanningResult,
  // @ts-ignore
  type BarcodeType,
  PermissionStatus,
  // @ts-ignore
  scanFromURLAsync
} from 'expo-camera'
import React from 'react'
import { BackHandler, Dimensions, Image, NativeEventSubscription, Platform, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native'
import RootSiblings from 'react-native-root-siblings'
import { initialWindowMetrics } from 'react-native-safe-area-context'

import { deviceAccess, checkAccess } from '../../utils/deviceAccess'
import { invoke } from '../../utils/result'
import { chooseImage } from '../chooseImage'
import iconClose from './icon_close.png'
import iconPic from './icon_pic.png'

export let scannerView: RootSiblings | undefined

const codeMap: Record<BarcodeType, keyof Taro.scanCode.QRType> = {
  aztec: 'AZTEC',
  codabar: 'CODABAR',
  code39: 'CODE_39',
  code93: 'CODE_93',
  code128: 'CODE_128',
  datamatrix: 'DATA_MATRIX',
  ean13: 'EAN_13',
  ean8: 'EAN_8',
  itf14: 'ITF',
  pdf417: 'PDF_417',
  upc_a: 'UPC_A',
  upc_e: 'UPC_E',
  qr: 'QR_CODE'
}

const typeMap: Record<string, BarcodeType[]> = {
  barCode: ['aztec', 'codabar', 'code39', 'code93', 'code128', 'ean13', 'ean8', 'itf14', 'upc_a', 'upc_e'],
  qrCode: ['qr'],
  datamatrix: ['datamatrix'],
  pdf417: ['pdf417']
}

const { width, height } = Dimensions.get('screen')

function getBarCodeTypes (types: string[]): BarcodeType[] {
  const result: BarcodeType[] = []

  for (const t of types) {
    result.push(...(typeMap[t] ?? []))
  }

  return [...new Set(result)]
}

function formatCodeType (type: string): keyof Taro.scanCode.QRType {
  return codeMap[type as BarcodeType] ?? 'QR_CODE'
}

function safeViewWrapper (element: React.ReactNode) {
  if (Platform.OS === 'ios') {
    return <View style={{
      paddingTop: Math.max(initialWindowMetrics?.insets.top || 0, 20),
    }}>{element}</View>
  }
  return element
}

let cancelScan: (() => void) | undefined

export function dismissScanner () { cancelScan?.() }

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
    zIndex: 1000
  },
  closeIcon: {
    position: 'absolute',
    left: 20,
    top: 10
  },
  closeImg: {
    width: 25,
    height: 25,
    marginTop: StatusBar.currentHeight,
  },
  closeBtnBg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center'
  },
  albumIcon: {
    position: 'absolute',
    right: 20,
    bottom: 40
  },
  albumImg: {
    width: 20,
    height: 20,
  },
  albumBtnBg: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center'
  }
})

async function scanFromPhoto (barcodeTypes: BarcodeType[]) {
  const picked = await chooseImage({ sourceType: ['album'], count: 1 })
  const imageUrl = picked.tempFilePaths?.[0]
  if (!imageUrl) throw new Error('cancel')
  const [code] = await scanFromURLAsync(imageUrl, barcodeTypes)
  if (!code) throw new Error('no code found')
  return code
}

type Scan = Omit<Taro.scanCode.SuccessCallbackResult, 'errMsg'>

export function scanCode (option: Taro.scanCode.Option = {}) {
  return invoke<Scan>('scanCode', option, () => new Promise<Scan>((resolve, reject) => {
    const { onlyFromCamera, scanType = ['barCode', 'qrCode'] } = option
    const barcodeTypes = getBarCodeTypes(scanType)
    if (!barcodeTypes.length) throw new Error('invalid scanType')
    dismissScanner()
    const access = deviceAccess()
    let unsubscribe: (() => void) | undefined
    let subscription: NativeEventSubscription | undefined
    let view: RootSiblings | undefined
    function finish () {
      if (cancelScan !== cancel) return false
      cancelScan = undefined
      scannerView = undefined
      unsubscribe?.()
      subscription?.remove()
      view?.destroy()
      return true
    }
    function fail (cause: unknown) { if (finish()) reject(cause) }
    function cancel () { fail(new Error('cancel')) }
    function onBarcodeScanned ({ data, type }: BarcodeScanningResult) {
      if (finish()) resolve({ charSet: 'UTF-8', path: '', rawData: '', result: data, scanType: formatCodeType(type) })
    }
    cancelScan = cancel
    async function open () {
      if (access) {
        await access.request('scope.camera', 'scanCode')
        if (cancelScan !== cancel) return
        checkAccess(access, 'scope.camera')
        unsubscribe = access.subscribe('scope.camera', allowed => {
          if (!allowed) fail(new Error('auth deny'))
        })
      }
      const { status } = await Camera.requestCameraPermissionsAsync()
      if (cancelScan !== cancel) return
      if (status !== PermissionStatus.GRANTED) throw new Error('permission denied')
      view = scannerView = new RootSiblings(
        <View style={styles.container}>
          <StatusBar hidden={Platform.OS === 'ios'} />
          <CameraView facing='back' onBarcodeScanned={onBarcodeScanned}
            onMountError={error => fail(new Error(error.message))}
            barcodeScannerSettings={{ barcodeTypes }} style={{ width, height }} />
          <TouchableOpacity accessibilityLabel='Close' style={styles.closeIcon} onPress={cancel}>
            {safeViewWrapper(<Image source={iconClose} style={styles.closeImg}/>)}
          </TouchableOpacity>
          {!onlyFromCamera && <TouchableOpacity accessibilityLabel='Album' style={styles.albumIcon}
            onPress={() => { void scanFromPhoto(barcodeTypes).then(onBarcodeScanned, fail) }}>
            {safeViewWrapper(<Image source={iconPic} style={styles.albumImg}/>)}
          </TouchableOpacity>}
        </View>
      )
      subscription = BackHandler.addEventListener('hardwareBackPress', () => { cancel(); return true })
    }
    void open().catch(fail)
  }))
}
