import { withHost } from '../../utils/host'
import { localHttp } from '../http'

export const addInterceptor = withHost('addInterceptor', localHttp.addInterceptor)
