import { PixelRatio, type View } from 'react-native'
import { checkSize, graphics } from '../Canvas/surface'

// The original subtree stays mounted. A bitmap is used only during a transition.
export async function capturePicture (node: React.RefObject<View | null>, size: { width: number, height: number }) {
  if (!node.current) return
  checkSize(PixelRatio.getPixelSizeForLayoutSize(size.width), PixelRatio.getPixelSizeForLayoutSize(size.height))
  const image = await graphics().makeImageFromView(node)
  if (!image) return
  try {
    const png = image.encodeToBase64(graphics().ImageFormat.PNG)
    if (png) return 'data:image/png;base64,' + png
  } finally { image.dispose() }
}
