import { PermissionsAndroid, Platform } from 'react-native'
import { requestPermission } from 'react-native-nitro-geolocation'
import type { LocationPermissionResponse } from 'expo-location'

export async function requestCoarsePermission () {
  if (Platform.OS === 'android') {
    const permission = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
    return await PermissionsAndroid.check(permission) ||
      await PermissionsAndroid.request(permission) === PermissionsAndroid.RESULTS.GRANTED
  }
  return await requestPermission() === 'granted'
}

export function preciseLocationGranted (permission: LocationPermissionResponse) {
  return permission.granted && permission.android?.accuracy !== 'coarse' &&
    permission.android?.accuracy !== 'none' && permission.ios?.accuracy !== 'reduced'
}
