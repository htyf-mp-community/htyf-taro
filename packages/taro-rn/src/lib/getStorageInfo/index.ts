import { errorHandler, successHandler } from '../../utils'
import { getStorageInfoSync } from '../getStorageInfoSync'

export async function getStorageInfo (option: Taro.getStorageInfo.Option = {}): Promise<TaroGeneral.CallbackResult> {
  const { success, fail, complete } = option
  const res = { errMsg: 'getStorageInfo:ok' }

  try {
    const result = { ...res, ...getStorageInfoSync() }
    // @ts-ignore
    return successHandler(success, complete)(result)
  } catch (err) {
    res.errMsg = err.message
    return errorHandler(fail, complete)(res)
  }
}
