import { errorHandler, successHandler } from '../../utils'
import { setStorageSync } from '../setStorageSync'

export async function setStorage (option: Taro.setStorage.Option): Promise<TaroGeneral.CallbackResult> {
  const { key, data, success, fail, complete } = option
  const res = { errMsg: 'setStorage:ok' }

  try {
    setStorageSync(key, data)
    return successHandler(success, complete)(res)
  } catch (err) {
    res.errMsg = err.message
    return errorHandler(fail, complete)(res)
  }
}
