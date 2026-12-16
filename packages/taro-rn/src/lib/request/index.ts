import { withHost } from '../../utils/host'
import { localHttp } from '../http'

export const request = withHost('request', localHttp.request)
export { interceptors } from '../http'
