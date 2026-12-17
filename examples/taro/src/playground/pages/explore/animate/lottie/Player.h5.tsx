import { Component, createRef, type CSSProperties } from 'react'
import lottie, { type AnimationItem } from 'lottie-web'

type Props = { style: CSSProperties, source: object, autoPlay: boolean, loop: boolean }

export default class Player extends Component<Props> {
  private container = createRef<HTMLDivElement>()
  private animation?: AnimationItem

  componentDidMount() {
    const { source, autoPlay, loop } = this.props
    // Lottie mutates animation data, so repeated page visits need a fresh copy.
    this.animation = lottie.loadAnimation({
      container: this.container.current!,
      renderer: 'svg', autoplay: autoPlay, loop,
      animationData: JSON.parse(JSON.stringify(source))
    })
  }

  play() { this.animation?.play() }
  componentWillUnmount() { this.animation?.destroy() }
  render() { return <div style={this.props.style} ref={this.container} /> }
}
