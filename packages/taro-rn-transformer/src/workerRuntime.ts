// The transformer emits this codec on both sides of the WebView string
// transport. Stringify functions only in Node at build time, never in Hermes.
export function workerCodec () {
  type Row = [string, any, ...number[]]
  const types = new Set(['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array',
    'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array', 'DataView'])
  const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

  function encode (value: unknown) {
    const nodes: Row[] = []
    const seen = new Map<object, number>()
    function visit (v: any): number {
      if (typeof v === 'function' || typeof v === 'symbol') throw new TypeError('Worker.postMessage: data cannot be cloned')
      if (v && typeof v === 'object' && seen.has(v)) return seen.get(v)!
      const id = nodes.length
      const row: Row = ['value', v]
      nodes.push(row)
      if (v === undefined) nodes[id] = ['void', 0]
      else if (typeof v === 'bigint') nodes[id] = ['big', String(v)]
      else if (typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0))) {
        nodes[id] = ['number', Object.is(v, -0) ? '-0' : String(v)]
      } else if (v && typeof v === 'object') {
        seen.set(v, id)
        const kind = Object.prototype.toString.call(v).slice(8, -1)
        if (kind === 'ArrayBuffer') nodes[id] = ['bytes', Array.from(new Uint8Array(v))]
        else if (ArrayBuffer.isView(v) && types.has(kind)) {
          nodes[id] = [kind, visit(v.buffer), v.byteOffset, v.byteLength]
        } else if (kind === 'Date') nodes[id] = ['date', String(v.getTime())]
        else if (kind === 'RegExp') nodes[id] = ['regexp', [v.source, v.flags]]
        else if (kind === 'Map') nodes[id] = ['map', Array.from(v, ([k, item]: any) => [visit(k), visit(item)])]
        else if (kind === 'Set') nodes[id] = ['set', Array.from(v, visit)]
        else if (kind === 'Object' || Array.isArray(v)) {
          nodes[id] = [Array.isArray(v) ? 'array' : 'object', Object.keys(v).map(k => [k, visit(v[k])]), Array.isArray(v) ? v.length : 0]
        } else throw new TypeError('Worker.postMessage: unsupported ' + kind)
      }
      return id
    }
    visit(value)
    return JSON.stringify(nodes)
  }

  function decode (data: string) {
    const nodes: Row[] = JSON.parse(data)
    const values: any[] = []
    function read (id: number): any {
      if (!Number.isInteger(id) || !own(nodes, String(id))) throw new Error('invalid worker message')
      if (own(values, String(id))) return values[id]
      const [kind, v, offset, length] = nodes[id]
      switch (kind) {
        case 'value': return v
        case 'void': return undefined
        case 'big': return BigInt(v)
        case 'number': return Number(v)
        case 'date': return (values[id] = new Date(Number(v)))
        case 'regexp': return (values[id] = new RegExp(v[0], v[1]))
        case 'bytes': return (values[id] = new Uint8Array(v).buffer)
        case 'map': {
          const m = values[id] = new Map()
          for (const [k, item] of v) m.set(read(k), read(item))
          return m
        }
        case 'set': {
          const s = values[id] = new Set()
          for (const item of v) s.add(read(item))
          return s
        }
        case 'array':
        case 'object': {
          const o = values[id] = kind === 'array' ? new Array(offset) : {}
          for (const [key, item] of v) Object.defineProperty(o, key, {
            value: read(item), enumerable: true, writable: true, configurable: true
          })
          return o
        }
        default: {
          if (!types.has(kind)) throw new Error('invalid worker type')
          const Type = (globalThis as any)[kind]
          if (typeof Type !== 'function' || nodes[v]?.[0] !== 'bytes') throw new Error('invalid worker view')
          return (values[id] = new Type(read(v), offset, length / (Type.BYTES_PER_ELEMENT || 1)))
        }
      }
    }
    return read(0)
  }
  return { encode, decode }
}

// Runs only in the dedicated Web Worker. The package supplies functions,
// not strings to eval. There is no RN module resolver in this environment.
export function runWorker (entry: string, experimental: boolean, userData: string,
  factories: Record<string, Function>, codec: ReturnType<typeof workerCodec>) {
  const scope = globalThis as any
  const cache = new Map<string, { exports: unknown }>()
  const listeners = new Set<Function>()
  const worker = {
    env: Object.freeze({ USER_DATA_PATH: userData }),
    onMessage (fn: Function) {
      if (typeof fn !== 'function') throw new TypeError('Worker.onMessage requires a function')
      listeners.add(fn)
    },
    postMessage (value: unknown) { scope.postMessage(codec.encode(value)) },
    testOnProcessKilled () {
      if (!experimental) throw new Error('testOnProcessKilled requires useExperimentalWorker')
      scope.postMessage(null)
      scope.close()
    }
  }
  scope.worker = worker
  scope.onmessage = ({ data }) => {
    const message = codec.decode(data)
    for (const fn of Array.from(listeners)) fn({ message })
  }
  function load (path: string) {
    if (cache.has(path)) return cache.get(path)!.exports
    const module = { exports: {} }
    cache.set(path, module)
    function local (specifier: string) {
      if (!/^\.\.?\//.test(specifier)) throw new Error('Worker modules must be relative')
      const parts = path.split('/').slice(0, -1)
      for (const piece of specifier.split('/')) {
        if (piece === '..') {
          if (parts.length <= 1) throw new Error('Worker import outside package')
          parts.pop()
        } else if (piece && piece !== '.') parts.push(piece)
      }
      const key = parts.join('/').replace(/\.ts$/, '.js')
      const resolved = [key, key + '.js', key + '/index.js'].find(k => Object.prototype.hasOwnProperty.call(factories, k))
      if (!resolved) throw new Error('Worker module not found: ' + specifier)
      return load(resolved)
    }
    try { factories[path](module, module.exports, local, worker) } catch (error) {
      cache.delete(path)
      throw error
    }
    return module.exports
  }
  load(entry)
}
