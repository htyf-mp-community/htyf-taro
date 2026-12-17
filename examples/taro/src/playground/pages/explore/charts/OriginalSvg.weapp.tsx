import { Image } from '@tarojs/components'

export default function OriginalSvg({ svg }: { svg: string, width: number, height: number }) {
  return <Image mode='aspectFit' style={{ width: '100%', height: 320 }}
    src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} />
}
