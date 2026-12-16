import { withHost } from '../../utils/host'
import { localHttp } from '../http'

export const cleanInterceptors = withHost('cleanInterceptors', localHttp.cleanInterceptors)
