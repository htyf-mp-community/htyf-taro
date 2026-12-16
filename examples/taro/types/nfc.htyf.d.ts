import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface TaroStatic {
    offHCEMessage(listener?: onHCEMessage.Callback): void
  }
  interface NFCAdapter {
    readonly tech: Readonly<{
      isoDep: 'IsoDep', mifareClassic: 'MifareClassic', mifareUltralight: 'MifareUltralight',
      ndef: 'Ndef', nfcA: 'NfcA', nfcB: 'NfcB', nfcF: 'NfcF', nfcV: 'NfcV'
    }>
    getNfcF(): NfcF
  }
  interface Ndef {
    offNdefMessage(listener?: Ndef.onNdefMessage.Callback): void
  }
}
