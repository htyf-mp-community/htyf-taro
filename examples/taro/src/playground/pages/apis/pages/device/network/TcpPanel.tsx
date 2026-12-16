import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import { useEffect, useRef, useState } from 'react'

export default function TcpPanel () {
  const socket = useRef<Taro.TCPSocket | null>(null)
  const [address, setAddress] = useState('')
  const [port, setPort] = useState('')
  const [text, setText] = useState('')
  const [state, setState] = useState<'idle' | 'opening' | 'open'>('idle')
  const [result, setResult] = useState('')
  const available = Taro.canIUse('createTCPSocket')

  useEffect(() => () => {
    const current = socket.current
    socket.current = null
    current?.close()
  }, [])

  function connect () {
    if (socket.current) return
    try {
      const tcp = Taro.createTCPSocket()
      socket.current = tcp
      setState('opening')
      setResult('正在连接')
      let failed = false
      tcp.onConnect(() => {
        if (socket.current !== tcp) return
        setState('open')
        setResult('已连接')
      })
      tcp.onMessage(({ message, remoteInfo }) => {
        if (socket.current !== tcp) return
        const hex = Array.from(new Uint8Array(message).slice(0, 32), n => n.toString(16).padStart(2, '0')).join(' ')
        setResult(remoteInfo.address + ' 返回 ' + message.byteLength + ' 字节，' + hex + (message.byteLength > 32 ? '…' : ''))
      })
      tcp.onError(({ errMsg }) => {
        if (socket.current !== tcp) return
        failed = true
        setResult(errMsg)
      })
      tcp.onClose(() => {
        if (socket.current !== tcp) return
        socket.current = null
        setState('idle')
        if (!failed) setResult('连接已关闭')
      })
      tcp.connect({ address: address.trim(), port: Number(port), timeout: 5 })
    } catch (error) {
      const current = socket.current
      socket.current = null
      current?.close()
      setState('idle')
      setResult((error as Error).message)
    }
  }

  return <View>
    <Text>TCP 连接</Text>
    {available ? <View>
      <Text>仅连接自己的局域网设备或宿主允许的服务器。内容以明文发送，请勿填写敏感信息。</Text>
      <Input placeholder='设备 IPv4 地址或服务器域名' value={address} disabled={state !== 'idle'} onInput={e => setAddress(e.detail.value)} />
      <Input placeholder='TCP 端口' type='number' value={port} disabled={state !== 'idle'} onInput={e => setPort(e.detail.value)} />
      <Button disabled={state !== 'idle'} onClick={connect}>建立 TCP 连接</Button>
      <Input placeholder='填写要发送的文本' value={text} onInput={e => setText(e.detail.value)} />
      <Button disabled={state !== 'open' || !text} onClick={() => socket.current?.write(text)}>发送文本</Button>
      <Button disabled={state !== 'open'} onClick={() => socket.current?.write(new Uint8Array([0, 128, 255]).buffer)}>发送三个字节</Button>
      <Button disabled={state === 'idle'} onClick={() => socket.current?.close()}>关闭 TCP 连接</Button>
      <Text>{result}</Text>
    </View> : <Text>当前宿主未提供 TCP 连接。</Text>}
  </View>
}
