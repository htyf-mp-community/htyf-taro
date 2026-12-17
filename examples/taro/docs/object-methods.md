# Taro Demo 对象方法核对

以 1.0.21 的 35 个禁用方法为基准，1.0.22 接入地图 14 个、文件系统 4 个，剩余 17 个在详情中禁用并展示原因。对象方法合计 248 个，其中可演示 231 个。顶层 API 和组件的统计单独计算。

[1.0.22 双端示例包](https://github.com/htyf-mp-community/demo/commit/c7b172e22130d6f02364d3b0113c2d2207c039fa) 已随[应用源](https://raw.githubusercontent.com/htyf-mp-community/demo/main/apps.json) 2.0.25 发布。更新应用源后，在「接口」搜索方法名或完整名称。

示例直接调用 Taro，运行时用 `canIUse` 查询方法。完整体验需要配套的 mp-rnsdk、mp-jssdk 和 Taro 运行时。旧宿主缺少对应方法时，入口保留并显示禁用原因。

## 文件管理器

[文件示例](../src/playground/pages/demos/network.tsx) 通过 `Taro.getFileSystemManager()` 读写独立目录里的示例文件，用完清理。宿主在当前小程序文件沙箱内调用 brotli 和 fflate，校验输入与输出大小、条目数、路径、重复名称、符号链接和 CRC。单个压缩包与解压总量各限 8 MiB，ZIP 最多 256 项，支持普通存储和 Deflate，不支持加密、多卷和 ZIP64。

| 方法 | 状态 | 操作与边界 |
| --- | --- | --- |
| FileSystemManager.readCompressedFile | 已接入 | 异步读取 br，返回 data 中的 ArrayBuffer。 |
| FileSystemManager.readCompressedFileSync | 已接入 | 同步读取 br，直接返回 ArrayBuffer。 |
| FileSystemManager.readZipEntry | 已接入 | 可读取全部文件或指定条目，按条目处理编码、起点和长度。示例读取 docs/hello.txt。 |
| FileSystemManager.unzip | 已接入 | 解压后重新读文件校验。遇到已有目标文件会失败，写入出错时尝试清理本次写入。 |

## 地图

[地图示例](../src/playground/pages/demos/devices.tsx) 先点「显示地图」，通过 `Taro.createMapContext('demo-map')` 控制同一页的 react-native-maps 实例。建议先监听事件，再启用聚合、添加标记。图片支持 HTTPS 和内嵌 PNG、JPEG、WebP。图层的更新和移除需要先添加对应 ID。

| 方法 | 状态 | 操作与边界 |
| --- | --- | --- |
| MapContext.setLocMarkerIcon | 已接入 | 开启定位显示后，在收到位置更新时显示自定义图标。需要用户授权和可用位置。 |
| MapContext.translateMarker | 已接入 | 按时长移动中心标记至目标，支持旋转和动画结束回调。 |
| MapContext.moveAlong | 已接入 | 按路径分段移动，可随方向转动。尚未实现按精度回传轨迹点。 |
| MapContext.setCenterOffset | 已接入 | 按视图比例调整中心，可恢复到原始中心。 |
| MapContext.addGroundOverlay | 已接入 | 用西南角和东北角确定图片覆盖范围。 |
| MapContext.updateGroundOverlay | 已接入 | 按 ID 更新图片、显示状态或透明度。 |
| MapContext.removeGroundOverlay | 已接入 | 按 ID 移除已添加的图片。 |
| MapContext.addArc | 已接入 | 用经过指定点的投影折线绘制圆弧，可设置颜色和线宽。 |
| MapContext.removeArc | 已接入 | 按 ID 移除圆弧。找不到该 ID 时返回失败。 |
| MapContext.openMapApp | 已接入 | 通过系统链接交给 iOS 地图或 Android 地图应用，缺少可处理的应用时返回失败。 |
| MapContext.addMarkers | 已接入 | 示例一次添加 5 个可参与聚合的标记。 |
| MapContext.removeMarkers | 已接入 | 按 ID 移除指定标记，保留中心标记。 |
| MapContext.initMarkerCluster | 已接入 | 设置网格大小、默认样式和点击缩放。按可见跨度聚合，与供应商算法可能有差异。 |
| MapContext.on | 已接入 | 监听 markerClusterCreate 和 markerClusterClick，页面卸载时释放。 |
| MapContext.addCustomLayer | 禁用 | 缺少腾讯地图个性化图层服务，无法按图层 ID 加载。 |
| MapContext.removeCustomLayer | 禁用 | 缺少对应个性化图层实例和移除接口。 |
| MapContext.addVisualLayer | 禁用 | 未接入腾讯地图可视化图层服务和数据源。 |
| MapContext.removeVisualLayer | 禁用 | 没有可管理的可视化图层实例。 |

## 直播与相机

下列方法及上表的专有图层方法均保留调用入口与失败回调。相机帧监听在 start 时报告不可用。Demo 禁用操作，避免产生成功误报。

| 方法 | 状态 | 操作与边界 |
| --- | --- | --- |
| LivePlayerContext.startCasting | 禁用 | 当前 VLC 播放器适配层未提供投屏设备发现和连接。 |
| LivePlayerContext.switchCasting | 禁用 | 缺少可切换的投屏目标和会话控制。 |
| LivePlayerContext.reconnectCasting | 禁用 | 没有可恢复的接收端标识和连接。 |
| LivePlayerContext.exitCasting | 禁用 | 缺少终止投屏会话的接口。本机播放仍可单独停止。 |
| LivePusherContext.playBGM | 禁用 | 当前 react-native-nitro-rtmp-publisher 未开放将背景音轨混入上行流的接口。 |
| LivePusherContext.pauseBGM | 禁用 | 缺少可单独暂停的混音轨。 |
| LivePusherContext.resumeBGM | 禁用 | 缺少混音轨和播放进度。 |
| LivePusherContext.stopBGM | 禁用 | 无法单独停止背景音轨并保持麦克风推流。 |
| LivePusherContext.setBGMVolume | 禁用 | 缺少背景音轨的音量控制。 |
| LivePusherContext.setMICVolume | 禁用 | 麦克风仅支持静音切换，未提供连续增益设置。 |
| LivePusherContext.sendMessage | 禁用 | 未开放向推流写入 SEI 消息的接口。 |
| LivePusherContext.snapshot | 禁用 | 推流器无法导出当前视频帧，预览截图可能与上行画面不同。 |
| CameraContext.onCameraFrame | 禁用 | 当前 expo-camera 适配层只提供拍照、录制等操作，没有连续原始帧。 |

## 验证范围

`pnpm check:playground` 覆盖全部 18 个新增方法的调用和禁用状态。测试模拟旧宿主缺少这些方法，检查禁用原因，并确认原来的文件创建和打开流程仍然可用。

在现有 iPhone 17 Pro 模拟器上对 1.0.22 的开发构建执行了 4 个文件方法和 12 个地图方法。示例文件均读出 `Hello, Taro Playground!`。定位图标的真实位置更新、唤起外部地图和 Android 设备表现尚未验证。模拟器验证后微调了示例坐标和圆弧采样，并用回归测试检查经过点。

接口名称与参数参考本项目安装的 Taro 和微信小程序类型声明，以及 [Taro 文件管理器](https://docs.taro.zone/docs/apis/files/FileSystemManager)、[地图上下文](https://docs.taro.zone/docs/apis/media/map/MapContext)和[推流上下文](https://docs.taro.zone/docs/apis/media/live/LivePusherContext)。以上限制按本项目当前宿主和适配层判断。
