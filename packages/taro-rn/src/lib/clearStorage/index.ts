import { errorHandler, successHandler } from '../../utils'
import { clearStorageSync } from '../clearStorageSync'

export async function clearStorage (option: Taro.clearStorage.Option = {}): Promise<TaroGeneral.CallbackResult> {
  const { success, fail, complete } = option
  const res = { errMsg: 'clearStorage:ok' }

  try {
    clearStorageSync()
    return successHandler(success, complete)(res)
  } catch (err) {
    res.errMsg = err.message
    return errorHandler(fail, complete)(res)
  }
}
