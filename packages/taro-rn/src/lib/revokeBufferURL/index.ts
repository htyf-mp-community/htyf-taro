import { withHost } from '../../utils/host'
import { files } from '../file'

export const revokeBufferURL = withHost('revokeBufferURL', (input: string) => files().api.revokeBufferURL(input))
