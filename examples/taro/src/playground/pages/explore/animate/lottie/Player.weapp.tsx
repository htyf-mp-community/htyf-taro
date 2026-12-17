import { Component, type CSSProperties } from 'react'
import Taro from '@tarojs/taro'
import { Canvas, Text } from '@tarojs/components'
import lottie from 'lottie-miniprogram'

type Props = { style: CSSProperties, source: object, autoPlay: boolean, loop: boolean }
let sequence = 0

export default class Player extends Component<Props> {
  private id = 'lottie-' + (++sequence)
  private active = false
  private animation?: { play(): void, destroy(): void }
  state = { failed: false }

  componentDidMount() {
    this.active = true
    Taro.nextTick(() => {
      if (!this.active) return
      Taro.createSelectorQuery().select('#' + this.id).fields({ node: true, size: true }).exec(([box]) => {
        if (!this.active) return
        if (!box?.node || !box.width || !box.height) return this.setState({ failed: true })
        const canvas = box.node
        const ratio = Taro.getWindowInfo().pixelRatio
        canvas.width = box.width * ratio
        canvas.height = box.height * ratio
        lottie.setup(canvas)
        const { source, autoPlay, loop } = this.props
        this.animation = lottie.loadAnimation({
          renderer: 'canvas', autoplay: autoPlay, loop,
          rendererSettings: { context: canvas.getContext('2d') },
          animationData: JSON.parse(JSON.stringify(source))
        })
      })
    })
  }
  play() { this.animation?.play() }
  componentWillUnmount() {
    this.active = false
    this.animation?.destroy()
  }
  render() {
    if (this.state.failed) return <Text>动画画布未就绪，请重新进入页面</Text>
    return <Canvas type='2d' id={this.id} style={this.props.style} />
  }
}
