import { invoke } from '../utils/result'
import type { createFileApi } from './files'

type Reader = { size: number, read: (offset: number, length: number) => Uint8Array }
type Box = { start: number, end: number, type: string }
const orientations: Record<string, keyof Taro.getVideoInfo.Orientation> = {
  '1,0,0,1': 'up', '-1,0,0,-1': 'down', '0,-1,1,0': 'left', '0,1,-1,0': 'right',
  '-1,0,0,1': 'up-mirrored', '1,0,0,-1': 'down-mirrored',
  '0,1,1,0': 'left-mirrored', '0,-1,-1,0': 'right-mirrored'
}

// ISO Base Media / QuickTime. Seek over mdat even if the movie header is at
// the end. Limit box count and table sizes before requesting any native reads.
export function parseVideoInfo ({ size, read }: Reader) {
  const file: Box = { start: 0, end: size, type: 'file' }
  let remaining = 4096
  function view (box: Box, offset: number, length: number) {
    if (box.start + offset + length > box.end || length < 0) throw new Error('truncated ' + box.type)
    const bytes = read(box.start + offset, length)
    if (bytes.byteLength !== length) throw new Error('short video read')
    return new DataView(bytes.buffer, bytes.byteOffset, length)
  }
  function uint64 (data: DataView, offset: number) {
    const value = data.getUint32(offset) * 4294967296 + data.getUint32(offset + 4)
    if (!Number.isSafeInteger(value)) throw new Error('invalid video offset')
    return value
  }
  function name (data: DataView, offset: number) {
    return String.fromCharCode(...[0, 1, 2, 3].map(i => data.getUint8(offset + i)))
  }
  function children (parent: Box) {
    const list: Box[] = []
    for (let i = 0; i + 8 <= parent.end - parent.start;) {
      if (--remaining < 0) throw new Error('too many video boxes')
      const header = view(parent, i, 8)
      const small = header.getUint32(0)
      const length = small === 1 ? uint64(view(parent, i + 8, 8), 0) : small || parent.end - parent.start - i
      const start = parent.start + i + (small === 1 ? 16 : 8)
      const end = parent.start + i + length
      if (end < start || end > parent.end) throw new Error('invalid video box size')
      list.push({ start, end, type: name(header, 4) })
      i += length
    }
    return list
  }
  function required (list: Box[], type: string) {
    const found = list.find(box => box.type === type)
    if (!found) throw new Error('missing ' + type)
    return found
  }
  const top = children(file)
  const ftyp = top.find(box => box.type === 'ftyp')
  const brand = ftyp ? name(view(ftyp, 0, 4), 0) : 'qt  '
  const type = brand === 'qt  ' ? 'mov' : brand.startsWith('3g') ? '3gp' : brand.startsWith('M4V') ? 'm4v' : 'mp4'
  const movie = children(required(top, 'moov'))
  for (const track of movie.filter(box => box.type === 'trak')) {
    const boxes = children(track)
    const media = children(required(boxes, 'mdia'))
    if (name(view(required(media, 'hdlr'), 8, 4), 0) !== 'vide') continue
    const tkhd = required(boxes, 'tkhd')
    const transform = view(tkhd, view(tkhd, 0, 1).getUint8(0) === 1 ? 52 : 40, 44)
    const matrix = [0, 4, 12, 16].map(i => Math.sign(transform.getInt32(i))).join(',')
    const orientation = orientations[matrix]
    if (!orientation) throw new Error('unsupported video transform')
    const mdhd = required(media, 'mdhd')
    const extended = view(mdhd, 0, 1).getUint8(0) === 1
    const clock = view(mdhd, extended ? 20 : 12, extended ? 12 : 8)
    const ticks = extended ? uint64(clock, 4) : clock.getUint32(4)
    const duration = ticks / clock.getUint32(0)
    const table = children(required(children(required(media, 'minf')), 'stbl'))
    const samples = required(table, 'stsz')
    const summary = view(samples, 4, 8)
    const fixed = summary.getUint32(0)
    const count = summary.getUint32(4)
    if (!count || count > 4000000 || !Number.isFinite(duration) || duration <= 0) {
      throw new Error('invalid or fragmented video')
    }
    let bytes = fixed * count
    if (!fixed) {
      for (let i = 0; i < count; i += 16384) {
        const data = view(samples, 12 + i * 4, Math.min(count - i, 16384) * 4)
        for (let j = 0; j < data.byteLength; j += 4) bytes += data.getUint32(j)
      }
    }
    const width = Math.round(transform.getUint32(36) / 65536)
    const height = Math.round(transform.getUint32(40) / 65536)
    if (!width || !height || !bytes || bytes > size) throw new Error('invalid video metadata')
    return { width, height, type, orientation, duration, size: size / 1024, fps: count / duration, bitrate: bytes * 8 / duration / 1000 }
  }
  throw new Error('video track not found')
}

export function videoInfo (options: Taro.getVideoInfo.Option, files: Pick<ReturnType<typeof createFileApi>, 'withReader'>) {
  return invoke('getVideoInfo', options, () => files.withReader(options?.src, parseVideoInfo))
}
