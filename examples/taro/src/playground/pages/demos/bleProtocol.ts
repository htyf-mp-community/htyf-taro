// Both phones use the same characteristic. The advertised service and the
// invitation in the QR code are unique to one foreground session.
export const characteristicId = 'E3596123-74EF-4312-9885-E0500281C564'
export const maxBytes = 512
export const hello = 1
export const accepted = 2
export const goodbye = 3
const message = 4
const prefix = 'HTYF:BLE:1:'
const invitation = /^([A-F0-9]{8}-[A-F0-9]{4}-4[A-F0-9]{3}-[89AB][A-F0-9]{3}-[A-F0-9]{12}):([A-F0-9]{16})$/

export function makeCode(random: ArrayBuffer) {
  if (random.byteLength !== 24) throw Error('无法生成连接码')
  const bytes = new Uint8Array(random)
  bytes[6] = bytes[6] & 15 | 64
  bytes[8] = bytes[8] & 63 | 128
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase()
  return prefix + [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-') + ':' + hex.slice(32)
}

export function parseCode(code: string) {
  const parts = code.startsWith(prefix) && invitation.exec(code.slice(prefix.length))
  if (!parts) throw Error('请扫描另一台手机在蓝牙 Demo 中出示的连接码')
  return { serviceId: parts[1], ticket: parts[2] }
}

// The mini program runtime need not provide TextEncoder or Node's Buffer.
export function utf8(text: string) {
  const raw = encodeURIComponent(text).replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}

export function byteLength(text: string) {
  try { return utf8(text).length } catch { return Infinity }
}

// Fit the default ATT MTU of 23. A sequence number and final bit allow UTF-8
// characters to span packets and prevent delivery of incomplete messages.
const payloadSize = 17
export function packets(text: string) {
  const bytes = utf8(text)
  if (!bytes.length || bytes.length > maxBytes) throw Error('消息需为 1 至 512 字节')
  const result: ArrayBuffer[] = []
  for (let i = 0; i < bytes.length; i += payloadSize) {
    const chunk = bytes.subarray(i, i + payloadSize)
    result.push(new Uint8Array([message, i / payloadSize, Number(i + chunk.length === bytes.length), ...chunk]).buffer)
  }
  return result
}

export function receiver() {
  let bytes: number[] = []
  return (packet: Uint8Array) => {
    const [kind, index, last] = packet
    if (index === 0) bytes = []
    if (kind !== message || index * payloadSize !== bytes.length || last > 1 ||
        packet.length < 4 || packet.length > 20 || (!last && packet.length !== 20) ||
        bytes.length + packet.length - 3 > maxBytes) {
      bytes = []
      throw Error('收到的分包不完整，请重新连接')
    }
    bytes.push(...packet.subarray(3))
    if (!last) return
    const data = bytes
    bytes = []
    try { return decodeURIComponent(data.map(b => '%' + b.toString(16).padStart(2, '0')).join('')) }
    catch { throw Error('收到的消息编码无效') }
  }
}
