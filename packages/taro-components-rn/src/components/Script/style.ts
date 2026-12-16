const camel = (name: string) => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())

function unit (value: string, width: number) {
  const parts = value.match(/^([-+]?(?:\d+(?:\.\d*)?|\.\d+))(rpx|px)?$/i)
  if (!parts) return value
  return Number(parts[1]) * (parts[2]?.toLowerCase() === 'rpx' ? width / 750 : 1)
}

function transform (value: string, width: number) {
  if (value === 'none') return []
  const operations: Record<string, string | number>[] = []
  const pattern = /(translate[XY]?|scale[XY]?|rotate[XYZ]?|skew[XY]|perspective)\(([^()]+)\)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(value))) {
    const [, key, params] = match
    const [x, y] = params.trim().split(/[,\s]+/).map(v => unit(v, width))
    if (key === 'translate' || (key === 'scale' && y !== undefined)) {
      operations.push({ [key + 'X']: x }, { [key + 'Y']: y ?? 0 })
    } else operations.push({ [key]: x })
  }
  return operations.length ? operations : undefined
}

export function scriptStyle (value: unknown, width: number) {
  const style: Record<string, any> = {}
  if (!value) return style
  const pairs: [string, unknown][] = []
  if (typeof value === 'string') {
    for (const entry of value.split(';')) {
      const index = entry.indexOf(':')
      if (index > 0) pairs.push([entry.slice(0, index), entry.slice(index + 1)])
    }
  } else if (typeof value === 'object') pairs.push(...Object.entries(value))
  for (const [key, raw] of pairs) {
    const name = camel(key.trim())
    if (!/^[a-zA-Z]\w*$/.test(name) || name in Object.prototype) continue
    if (typeof raw === 'string') {
      const text = raw.trim()
      if (name === 'transform') style[name] = transform(text, width)
      else style[name] = name === 'fontWeight' ? text : unit(text, width)
    } else if (raw == null || typeof raw === 'number' || Array.isArray(raw)) style[name] = raw
  }
  return style
}
