import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { Image } from 'react-native'

import { invoke } from '../utils/result'

function getImageSize (src: string): Promise<{ width: number, height: number } | null> {
  return new Promise((resolve) => {
    Image.getSize(
      src,
      (width, height) => resolve({ width, height }),
      () => resolve(null)
    )
  })
}

function getSaveFormat (src: string): SaveFormat {
  return src.startsWith('data:image/png;') || src.toLocaleLowerCase().endsWith('.png') ? SaveFormat.PNG : SaveFormat.JPEG
}

async function createCompressedImage (
  src: string,
  quality: number,
  width = 800,
  height = 800
) {
  const image = await ImageManipulator.manipulate(src)
    .resize({ width, height })
    .renderAsync()

  return image.saveAsync({
    format: getSaveFormat(src),
    compress: quality / 100,
  })
}

export function compress (opts: Taro.compressImage.Option, allowTemp: (path: string) => void, resolveImage = (uri: string) => uri) {
  return invoke('compressImage', opts, async () => {
    const { quality = 80 } = opts
    const src = resolveImage(opts.src)
    if (!src || !Number.isFinite(quality) || quality < 0 || quality > 100) throw new Error('invalid parameters')
    const size = await getImageSize(src)
    if (!size) throw new Error('invalid source')
    const { uri } = await createCompressedImage(src, quality, size.width, size.height)
    allowTemp(uri)
    return { tempFilePath: uri }
  })
}
