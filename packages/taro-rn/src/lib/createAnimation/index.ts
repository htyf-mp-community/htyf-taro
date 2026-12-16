type Operation = Exclude<keyof Taro.Animation, 'step' | 'export'>
type Command = { type: Operation, args: (number | string | undefined)[] }
type Action = { animates: Command[], option: Taro.Animation.StepOption }

// Keep the wire format plain. A page and its host can be in different JS runtimes.
export function createAnimation (options: Taro.createAnimation.Option = {}): Taro.Animation {
  const {
    duration = 400, delay = 0, timingFunction = 'linear', transformOrigin = '50% 50% 0'
  } = options
  let actions: Action[] = []
  const pending = new Map<Operation, Command>()
  const add = (type: Operation) => (...args: Command['args']) => {
    pending.set(type, { type, args })
    return animation
  }
  const animation: Taro.Animation = {
    matrix: add('matrix'), matrix3d: add('matrix3d'),
    rotate: add('rotate'), rotate3d: add('rotate3d'),
    rotateX: add('rotateX'), rotateY: add('rotateY'), rotateZ: add('rotateZ'),
    scale: add('scale'), scale3d: add('scale3d'),
    scaleX: add('scaleX'), scaleY: add('scaleY'), scaleZ: add('scaleZ'),
    skew: add('skew'), skewX: add('skewX'), skewY: add('skewY'),
    translate: add('translate'), translate3d: add('translate3d'),
    translateX: add('translateX'), translateY: add('translateY'), translateZ: add('translateZ'),
    opacity: add('opacity'), backgroundColor: add('backgroundColor'),
    width: add('width'), height: add('height'),
    top: add('top'), right: add('right'), bottom: add('bottom'), left: add('left'),
    step (override = {}) {
      actions.push({
        animates: [...pending.values()],
        option: {
          duration: override.duration ?? duration,
          delay: override.delay ?? delay,
          timingFunction: override.timingFunction ?? timingFunction,
          transformOrigin: override.transformOrigin ?? transformOrigin
        }
      })
      pending.clear()
      return animation
    },
    export () {
      const data = { actions }
      actions = []
      pending.clear()
      return data
    }
  }
  return animation
}
