import FocusedDemo from '../../../../demos/FocusedDemo'
import { featureURL } from '../../../../demos/catalog'
import Taro, { useRouter } from "@tarojs/taro";
import { Button, Text, View } from "@tarojs/components";
import { useCallback, useEffect, useState } from "react";
import UdpPanel from './UdpPanel'
import TcpPanel from './TcpPanel'
import QualityPanel from './QualityPanel'
import ServicePanel from './ServicePanel'
import WifiPanel from './WifiPanel'
import NfcPanel from './NfcPanel'
import PeripheralPanel from './PeripheralPanel'
import BeaconPanel from './BeaconPanel'
import JSONTree from '../../../../components/jsontree';

import "./index.scss";

/**
 * 设备-网络
 * @returns 
 */
const Index = () => {
  const { focus } = useRouter().params
  const [networkStatus1, setNetworkStatus1] = useState({});
  const [networkStatus2, setNetworkStatus2] = useState({});

  const _handleCallback1 = useCallback((res: Taro.onNetworkStatusChange.CallbackResult) => {
    console.log("回调函数 C1", res);
    setNetworkStatus1(res);
  }, []);

  const _handleCallback2 = useCallback((res: Taro.onNetworkStatusChange.CallbackResult) => {
    console.log("回调函数 C2", res);
    setNetworkStatus2(res)
  }, []);

  // 离开演示页时释放自己的回调，避免返回后重复订阅。
  useEffect(() => () => {
    Taro.offNetworkStatusChange(_handleCallback1);
    Taro.offNetworkStatusChange(_handleCallback2);
  }, [_handleCallback1, _handleCallback2]);

  const panels = {
    wifi: <WifiPanel />,
    beacon: <BeaconPanel />,
    peripheral: <PeripheralPanel />,
    nfc: <NfcPanel />,
    discovery: <ServicePanel />
  }
  if (focus && Object.prototype.hasOwnProperty.call(panels, focus)) {
    return <FocusedDemo focus={focus}>
      {focus === 'peripheral' && <Button className='demo-control' onClick={() => Taro.navigateTo({ url: featureURL('ble') })}>
        双机扫码连接与收发
      </Button>}
      {panels[focus as keyof typeof panels]}
    </FocusedDemo>
  }
  return (
    <View className="api-page">
      <View className="api-page__body">
        {!focus && Object.values(panels).map((panel, i) => <View key={i}>{panel}</View>)}
        <Text className='example-header'>网络连接与状态</Text>
        <QualityPanel />
        <TcpPanel />
        <UdpPanel />
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.onNetworkStatusChange(_handleCallback1);
          }}
        >
          Taro.onNetworkStatusChange(C1)
        </Button>
        <JSONTree data={networkStatus1} />
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.onNetworkStatusChange(_handleCallback2);
          }}
        >
          Taro.onNetworkStatusChange(C2)
        </Button>
        <JSONTree data={networkStatus2} />
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            Taro.offNetworkStatusChange(_handleCallback1);
          }}
        >
          Taro.offNetworkStatusChange(C1)
        </Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            Taro.offNetworkStatusChange(_handleCallback2);
          }}
        >
          Taro.offNetworkStatusChange(C2)
        </Button>
        <Button
          type="primary"
          className="api-page-btn-error"
          onClick={() => {
            Taro.offNetworkStatusChange(_handleCallback1);
            Taro.offNetworkStatusChange(_handleCallback2);
          }}
        >
          取消本页两组监听
        </Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.getNetworkType().then(res => {
              Taro.showToast({ title: '网络状态：' + res.networkType, icon: 'none' })
            })
          }}
        >
          Taro.getNetworkType()
        </Button>
      </View>
    </View>
  )
}

export default Index;
