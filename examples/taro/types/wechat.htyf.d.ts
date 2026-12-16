import '@tarojs/taro'

type WeChatOptions<S = {}, F = {}> = {
  success?: (data: S & { errMsg: string }) => void
  fail?: (error: F & { errMsg: string }) => void
  complete?: (result: { errMsg: string }) => void
}

declare module '@tarojs/taro' {
  interface TaroStatic {
    openHKOfflinePayView(options: WeChatOptions & {
      nonceStr: string, package: string, paySign: string, timeStamp: string, signType?: 'SHA1'
    }): void
    openOfficialAccountArticle(options: WeChatOptions<{ cancel: boolean, confirm: boolean }, { errCode: number }> & {
      url: string
    }): void
    requestMerchantTransfer(options: WeChatOptions & {
      mchId: string, package: string, appId?: string, openId?: string, subAppId?: string, subMchId?: string
    }): void
    requestPluginPayment(options: WeChatOptions & {
      fee: number, paymentArgs: Record<string, unknown>, version: 'develop' | 'trial' | 'release', currencyType?: string
    }): void
    requestVirtualPayment(options: WeChatOptions<{}, { errCode: number }> & {
      mode: 'short_series_goods' | 'short_series_coin'
      paySig: string
      signature: string
      signData: {
        attach: string, buyQuantity: number, currencyType: 'CNY', offerId: string,
        outTradeNo: string, env?: number, goodsPrice?: number, productId?: string
      }
    }): void
  }
}
