import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import { useEffect, useRef, useState } from 'react'

export default function UdpPanel () {
  const socket = useRef<Taro.UDPSocket | null>(null)
  const [local, setLocal] = useState('')
  const [port, setPort] = useState('')
  const [address, setAddress] = useState('')
  const [message, setMessage] = useState('')
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const available = Taro.canIUse('createUDPSocket')

  useEffect(() => () => {
    const current = socket.current
    socket.current = null
    current?.close()
  }, [])

  function bind () {
    if (socket.current) return
    try {
      const udp = Taro.createUDPSocket()
      socket.current = udp
      setBusy(true)
      let failed = false
      udp.onError(({ errMsg }) => {
        if (socket.current !== udp) return
        failed = true
        setStatus(errMsg)
      })
      udp.onClose(() => {
        if (socket.current !== udp) return
        socket.current = null
        setListening(false)
        setBusy(false)
        if (!failed) setStatus('UDP 已关闭')
      })
      udp.onMessage(({ message: bytes, remoteInfo }) => {
        if (socket.current !== udp) return
        failed = false
        const hex = Array.from(new Uint8Array(bytes).slice(0, 32), n => n.toString(16).padStart(2, '0')).join(' ')
        setStatus(remoteInfo.address + ':' + remoteInfo.port + ' 发来 ' + bytes.byteLength + ' 字节，' + hex)
      })
      udp.onListening(() => {
        if (socket.current !== udp) return
        setListening(true)
        udp.setTTL(64)
        setStatus('正在监听 UDP 端口 ' + bound)
      })
      const bound = local.trim() ? udp.bind(Number(local)) : udp.bind()
      setLocal(String(bound))
      setStatus('已绑定端口 ' + bound + '，等待授权')
    } catch (error) {
      const current = socket.current
      socket.current = null
      current?.close()
      setBusy(false)
      setListening(false)
      setStatus((error as Error).message)
    }
  }

  function send (binary: boolean) {
    const udp = socket.current
    if (!udp || !listening) return
    const target = { address: address.trim(), port: Number(port) }
    setStatus('等待 UDP 回应')
    if (binary) {
      udp.write({ ...target, message: new Uint8Array([255, 0, 128, 1]).buffer, offset: 1, length: 2 })
    } else {
      udp.send({ ...target, message })
    }
  }

  return <View>
    <Text>UDP 数据报</Text>
    {available ? <View>
      <Text>只向自己的设备或测试服务发送明文数据。UDP 不保证送达，接收时每条数据报应小于 4096 字节。</Text>
      <Input placeholder='本地端口，留空自动分配' type='number' value={local} disabled={busy} onInput={e => setLocal(e.detail.value)} />
      <Button disabled={busy} onClick={bind}>监听 UDP 端口</Button>
      <Input placeholder='接收方 IPv4 地址或域名' value={address} onInput={e => setAddress(e.detail.value)} />
      <Input placeholder='接收方端口' type='number' value={port} onInput={e => setPort(e.detail.value)} />
      <Input placeholder='要发送的 UDP 文本' value={message} onInput={e => setMessage(e.detail.value)} />
      <Button disabled={!listening || !message} onClick={() => send(false)}>发送 UDP 文本</Button>
      <Button disabled={!listening} onClick={() => send(true)}>发送中间两个字节</Button>
      <Button disabled={!busy} onClick={() => socket.current?.close()}>关闭 UDP 端口</Button>
      <Text>{status}</Text>
    </View> : <Text>当前宿主未提供 UDP 连接。</Text>}
  </View>
}
