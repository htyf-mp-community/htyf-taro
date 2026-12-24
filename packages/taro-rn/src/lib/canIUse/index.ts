import { Platform } from 'react-native'
import { getFileSystemManager } from '../file'
import * as hostApis from '../../hostApis'
import { supportsOption } from '../../utils/capabilities'
import { hostClient } from '../../utils/host'
import * as unsupported from '../unsupportedApi'

// Lists are generated from the public exports by the package's build script.
const available = new Set<string>([...require('../../../apiList'), ...require('../../../libList')])
for (const name of Object.keys(unsupported)) available.delete(name)

export function canIUse (schema: string): boolean {
  if (typeof schema !== 'string') return false
  if (schema === 'getStorage.object.encrypt' || schema === 'setStorage.object.encrypt') {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (schema === 'getBatteryInfoSync' && Platform.OS === 'ios') return false
  if (schema === 'openSystemBluetoothSetting' && Platform.OS !== 'android') return false
  if (/^requestSubscribe(?:Device)?Message(?:\.|$)/.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (/^(?:open-data|getUserProfile|getUserInfo)(?:\.|$)|^button\.(?:open-type\.(?:getUserInfo|chooseAvatar)|bind(?:getuserinfo|chooseavatar))$|^input\.type\.nickname$/.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (/^(?:channel-live|channel-video|functional-page-navigator|official-account)(?:\.|$)/.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (/^(?:createTCPSocket|TCPSocket|createUDPSocket|UDPSocket)(?:\.|$)/.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (/^(?:requestDeviceVoIP|getDeviceVoIPList|voip-room|(?:setEnable|join)1v1Chat|(?:join|exit|update|subscribe|on|off)VoIP\w+)(?:\.|$)/.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (schema === 'createLivePusherContext' || /^(live-pusher|LivePusherContext)(\.|$)/.test(schema)) {
    const client = hostClient() as { miniProgramLivePusher?: unknown } | undefined
    return !!client?.miniProgramLivePusher && (schema === 'createLivePusherContext' || supportsOption(schema))
  }
  if (schema === 'createLivePlayerContext' || /^(live-player|LivePlayerContext)(\.|$)/.test(schema)) {
    const client = hostClient() as { miniProgramLivePlayer?: unknown } | undefined
    return !!client?.miniProgramLivePlayer && (schema === 'createLivePlayerContext' || supportsOption(schema))
  }
  if (schema.startsWith('FileSystemManager.')) {
    const name = schema.slice('FileSystemManager.'.length)
    const manager = getFileSystemManager()
    return Object.prototype.hasOwnProperty.call(manager, name) && typeof manager[name as keyof typeof manager] === 'function'
  }
  if (schema === 'getMenuButtonBoundingClientRect') return !!hostClient()?.getMenuButtonBoundingClientRect
  if (/^(?:chooseAddress|chooseInvoiceTitle|chooseLicensePlate|createWorker|Worker|preDownloadSubpackage|PreDownloadSubpackageTask|NFCAdapter|Ndef|Nfc[ABFV]|IsoDep|MifareClassic|MifareUltralight|getNFCAdapter|startHCE|sendHCEMessage|onHCEMessage|BLEPeripheralServer|openBluetoothAdapter|onBLEPeripheralConnectionStateChanged|createBLEPeripheralServer|startBeaconDiscovery|getBeacons|onBeaconUpdate|onBeaconServiceChange|getRendererUserAgent|openVideoEditor|compressVideo|onMenuButtonBoundingClientRectWeightChange|onNetworkWeakChange|startLocalServiceDiscovery|onLocalService(?:Found|Lost|ResolveFail|DiscoveryStop)|connectWifi|getConnectedWifi|onWifiConnected|onWifiConnectedWithPartialInfo|onGetWifiList)\./.test(schema) ||
    schema === 'useAddToFavorites' || schema === 'onAddToFavorites' ||
    schema === 'button.open-type.share' || /^(?:addFileToFavorites|addVideoToFavorites|shareFileMessage|shareVideoMessage|showShareImageMenu|showShareMenu|hideShareMenu|updateShareMenu)\./.test(schema) ||
    schema === 'button.open-type.agreePrivacyAuthorization' || schema === 'button.bindagreeprivacyauthorization' ||
    /^(?:getPrivacySetting|getAppAuthorizeSetting|authorize|getSetting|openSetting|chooseContact|addPhoneContact|addPhoneCalendar|addPhoneRepeatCalendar|setVisualEffectOnCapture|getScreenRecordingState|restartMiniProgram|navigateToMiniProgram|navigateBackMiniProgram|openEmbeddedMiniProgram|postMessageToReferrerMiniProgram|navigator)\./.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (/^(?:ad|ad-custom|Ad|AdCustom|RewardedVideoAd|InterstitialAd|createRewardedVideoAd|createInterstitialAd)(?:\.|$)/.test(schema)) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  if (/^(?:CacheManager|createCacheManager|login|checkSession|UpdateManager|LogManager|RealtimeLogManager|RealtimeTagLogManager|getLogManager|setEnableDebug|getCommonConfig|(?:set|get)BackgroundFetchToken|(?:on|get)BackgroundFetchData)\./.test(schema) ||
      schema === 'request.success.fromCache' ||
      schema.startsWith('BackgroundAudioManager.') || schema.startsWith('WebAudioContext.') ||
      schema === 'showModal.object.editable' || schema === 'showModal.object.placeholderText' ||
      Object.prototype.hasOwnProperty.call(hostApis, schema.split('.')[0])) {
    return hostClient()?.taro?.canIUse?.(schema) ?? false
  }
  return available.has(schema) || supportsOption(schema)
}
