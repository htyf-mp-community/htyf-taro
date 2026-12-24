import { Platform } from 'react-native'

const gestures = ['tap', 'double-tap', 'long-press', 'pan', 'scale', 'horizontal-drag', 'vertical-drag', 'force-press']
  .map(kind => kind + '-gesture-handler')

// Public component tags use the WXML spelling, including grouped controls.
const tags = new Set([
  ...gestures, 'canvas', 'editor', 'snapshot', 'share-element', 'open-container', 'slot', 'native-slot', 'script',
  'draggable-sheet', 'nested-scroll-header', 'nested-scroll-body',
  'audio', 'list-builder', 'grid-builder', 'sticky-header', 'sticky-section',
  'match-media', 'root-portal', 'keyboard-accessory', 'navigation-bar', 'grid-view',
  'list-view', 'custom-wrapper', 'span', 'page-meta',
  'block', 'button', 'camera', 'checkbox', 'checkbox-group', 'cover-image', 'cover-view',
  'form', 'icon', 'image', 'input', 'label', 'map', 'movable-area', 'movable-view',
  'navigator', 'page-container', 'picker', 'picker-view', 'picker-view-column', 'progress',
  'radio', 'radio-group', 'rich-text', 'scroll-view', 'slider', 'swiper', 'swiper-item',
  'switch', 'text', 'textarea', 'live-player', 'live-pusher', 'video', 'view', 'web-view'
])

const audioMembers = {
  BackgroundAudioManager: 'src startTime title singer epname coverImgUrl protocol playbackRate duration currentTime paused buffered play pause stop seek onCanplay onWaiting onError onPlay onPause onSeeking onSeeked onEnded onStop onTimeUpdate onPrev onNext',
  InnerAudioContext: 'src startTime autoplay loop obeyMuteSwitch volume playbackRate duration currentTime paused buffered play pause stop seek destroy onCanplay onWaiting onError onPlay onPause onSeeking onSeeked onEnded onStop onTimeUpdate offCanplay offWaiting offError offPlay offPause offSeeking offSeeked offEnded offStop offTimeUpdate',
  RecorderManager: 'start pause resume stop onFrameRecorded onStart onPause onResume onStop onError onInterruptionBegin onInterruptionEnd',
  WebAudioContext: 'state onstatechange destination currentTime listener sampleRate close resume suspend createIIRFilter createWaveShaper createConstantSource createOscillator createGain createPeriodicWave createBiquadFilter createBufferSource createChannelMerger createChannelSplitter createDelay createPanner createBuffer decodeAudioData'
}
const fields: Record<string, readonly string[]> = {
  'Performance.getEntries': [], 'Performance.getEntriesByType': [], 'Performance.getEntriesByName': [],
  'Performance.createObserver': [], 'Performance.setBufferSize': [],
  'PerformanceObserver.observe': [], 'PerformanceObserver.disconnect': [], 'PerformanceObserver.supportedEntryTypes': [],
  'EntryList.getEntries': [], 'EntryList.getEntriesByType': [], 'EntryList.getEntriesByName': [],
  'snapshot.mode': ['view', 'picture'],
  'slot.name': [], 'native-slot.name': [],
  'script.src': [], 'script.module': [],
  'page-container.position': ['top', 'bottom', 'center', 'right'],
  'open-container.transition-type': ['fade', 'fadeThrough'],
  ...Object.fromEntries(('transition-duration closed-color closed-elevation closed-border-radius close-border-radius ' +
    'middle-color open-color open-elevation open-border-radius').split(' ').map(key => ['open-container.' + key, []])),
  ...Object.fromEntries(('show duration overlay round overlay-style custom-style close-on-slide-down bindclickoverlay ' +
    'bindbeforeenter bindenter bindafterenter bindbeforeleave bindleave bindafterleave').split(' ').map(key => ['page-container.' + key, []])),
  ...Object.fromEntries('mapkey transform duration easing-function transition-on-gesture worklet:onframe on-frame'
    .split(' ').map(key => ['share-element.' + key, []])),
  'share-element.shuttle-on-push': ['from', 'to'],
  'share-element.shuttle-on-pop': ['from', 'to'],
  'share-element.rect-tween-type': ['materialRectArc', 'materialRectCenterArc', 'linear', 'elasticIn', 'elasticOut',
    'elasticInOut', 'bounceIn', 'bounceOut', 'bounceInOut'],
  'onLazyLoadError.callback.type': ['subpackage'],
  'onLazyLoadError.callback.subpackage': [], 'onLazyLoadError.callback.errMsg': [],
  'Snapshot.width': [], 'Snapshot.height': [], 'Snapshot.takeSnapshot': [],
  'Snapshot.takeSnapshot.object.type': ['file', 'arraybuffer'],
  'Snapshot.takeSnapshot.object.format': ['png', 'rgba'],
  'cropImage.object.cropScale': ['1:1', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'],
  ...Object.fromEntries(gestures.flatMap(name =>
    ['tag', 'simultaneous-handlers', 'worklet:ongesture', 'worklet:should-accept-gesture',
      ...(name === 'force-press-gesture-handler' ? [] : ['worklet:should-response-on-move'])]
      .map(key => [name + '.' + key, []]))),
  ...Object.fromEntries(('read-only placeholder show-img-size show-img-toolbar show-img-resize bindready bindfocus bindblur bindinput bindstatuschange')
    .split(' ').map(key => ['editor.' + key, []])),
  ...Object.fromEntries(('blur clear format getContents getSelectionText insertDivider insertImage insertText redo removeFormat scrollIntoView setContents undo')
    .split(' ').map(key => ['EditorContext.' + key, []])),
  'canvas.type': ['2d'], 'canvas.canvas-id': [], 'canvas.disable-scroll': [],
  'canvasToTempFilePath.object.canvas': [], 'canvasToTempFilePath.object.fileType': ['png', 'jpg'],
  'createOffscreenCanvas.object.type': ['2d'],
  ...Object.fromEntries(['Canvas', 'OffscreenCanvas'].flatMap(type =>
    ['width', 'height', 'getContext', 'createImage', 'createPath2D', 'createImageData', 'requestAnimationFrame',
      'cancelAnimationFrame', 'toDataURL', 'toTempFilePath'].map(key => [type + '.' + key, []]))),
  ...Object.fromEntries(('arc arcTo beginPath bezierCurveTo clearRect clip closePath createCircularGradient ' +
    'createLinearGradient createPattern draw drawImage fill fillRect fillText lineTo measureText moveTo ' +
    'quadraticCurveTo rect reset restore rotate save scale setFillStyle setFontSize setGlobalAlpha setLineCap ' +
    'setLineDash setLineJoin setLineWidth setMiterLimit setShadow setStrokeStyle setTextAlign setTextBaseline ' +
    'setTransform stroke strokeRect strokeText transform translate fillStyle strokeStyle lineWidth lineCap ' +
    'lineJoin miterLimit lineDashOffset font globalAlpha globalCompositeOperation').split(' ').map(key => ['CanvasContext.' + key, []])),
  'DraggableSheetContext.scrollTo': [],
  'draggable-sheet.initial-child-size': [], 'draggable-sheet.min-child-size': [], 'draggable-sheet.max-child-size': [],
  'draggable-sheet.snap': [], 'draggable-sheet.snap-sizes': [],
  'scroll-view.associative-container': ['draggable-sheet', 'nested-scroll-view'],
  'scroll-view.type': ['nested'],
  'scroll-view.min-drag-distance': [],
  ...Object.fromEntries(('enhanced show-scrollbar bounces paging-enabled fast-deceleration upper-threshold lower-threshold ' +
    'bindscroll bindscrolltoupper bindscrolltolower bindscrollstart bindscrollend binddragstart binddragging binddragend ' +
    'worklet:onscrollstart worklet:onscrollupdate worklet:onscrollend').split(' ').map(key => ['scroll-view.' + key, []])),
  'view.animation': [], 'text.animation': [], 'image.animation': [], 'button.animation': [],
  'createAnimation.object.timingFunction': ['linear', 'ease', 'ease-in', 'ease-in-out', 'ease-out', 'step-start', 'step-end'],
  'createAnimation.object.duration': [], 'createAnimation.object.delay': [], 'createAnimation.object.transformOrigin': [],
  ...Object.fromEntries(Object.entries(audioMembers).flatMap(([type, names]) =>
    names.split(' ').map(name => [type + '.' + name, []]))),
  'RecorderManager.start.object.format': ['aac', 'wav', 'PCM', 'mp3'],
  'RecorderManager.start.object.duration': [],
  'RecorderManager.start.object.frameSize': [],
  'setInnerAudioOption.object.mixWithOther': [],
  'setInnerAudioOption.object.obeyMuteSwitch': [],
  'CameraContext.takePhoto': [], 'CameraContext.startRecord': [], 'CameraContext.stopRecord': [], 'CameraContext.setZoom': [],
  'live-pusher.url': [], 'live-pusher.mode': ['SD', 'HD', 'FHD'], 'live-pusher.autopush': [],
  'live-pusher.muted': [], 'live-pusher.enable-mic': [], 'live-pusher.auto-focus': [],
  'live-pusher.orientation': ['vertical', 'horizontal'], 'live-pusher.device-position': ['front', 'back'],
  'live-pusher.remote-mirror': [], 'live-pusher.local-mirror': ['auto', 'enable', 'disable'],
  'live-pusher.aspect': ['9:16', '3:4'], 'live-pusher.max-bitrate': [], 'live-pusher.fps': [],
  'live-pusher.audio-quality': ['high', 'low'], 'live-pusher.enable-ans': [],
  'live-pusher.video-width': [], 'live-pusher.video-height': [],
  'live-pusher.bindstatechange': [], 'live-pusher.binderror': [], 'live-pusher.bindnetstatus': [],
  'LivePusherContext.start': [], 'LivePusherContext.stop': [], 'LivePusherContext.pause': [],
  'LivePusherContext.resume': [], 'LivePusherContext.startPreview': [], 'LivePusherContext.stopPreview': [],
  'LivePusherContext.switchCamera': [], 'LivePusherContext.toggleTorch': [],
  'LivePusherContext.setZoom': [], 'LivePusherContext.setZoom.object.zoom': [], 'LivePusherContext.getMaxZoom': [],
  'live-player.src': [], 'live-player.mode': ['live'], 'live-player.autoplay': [], 'live-player.muted': [],
  'live-player.orientation': ['vertical', 'horizontal'], 'live-player.object-fit': ['contain', 'fillCrop'],
  'live-player.min-cache': [], 'live-player.sound-mode': ['speaker'], 'live-player.auto-pause-if-navigate': [],
  'live-player.auto-pause-if-open-native': [], 'live-player.picture-in-picture-mode': ['push'],
  'live-player.bindstatechange': [], 'live-player.bindfullscreenchange': [], 'live-player.bindnetstatus': [],
  'live-player.bindenterpictureinpicture': [], 'live-player.bindleavepictureinpicture': [],
  'LivePlayerContext.play': [], 'LivePlayerContext.pause': [], 'LivePlayerContext.resume': [],
  'LivePlayerContext.stop': [], 'LivePlayerContext.mute': [], 'LivePlayerContext.snapshot': [],
  'LivePlayerContext.snapshot.object.quality': ['raw', 'compressed'],
  'LivePlayerContext.snapshot.object.sourceType': ['stream'],
  'LivePlayerContext.requestFullScreen': [], 'LivePlayerContext.exitFullScreen': [],
  'LivePlayerContext.requestPictureInPicture': [], 'LivePlayerContext.exitPictureInPicture': [],
  'video.direction': ['0', '90', '-90'], 'video.bindfullscreenchange': [],
  'VideoContext.requestFullScreen.object.direction': ['0', '90', '-90'],
  'VideoContext.play': [], 'VideoContext.pause': [], 'VideoContext.stop': [], 'VideoContext.seek': [],
  'VideoContext.playbackRate': [], 'VideoContext.requestFullScreen': [], 'VideoContext.exitFullScreen': [],
  'MapContext.getCenterLocation': [], 'MapContext.getScale': [], 'MapContext.getRegion': [],
  'MapContext.getSkew': [], 'MapContext.getRotate': [], 'MapContext.moveToLocation': [],
  'MapContext.includePoints': [], 'MapContext.setBoundary': [], 'MapContext.toScreenLocation': [],
  'MapContext.fromScreenLocation': [],
  ...Object.fromEntries(('setLocMarkerIcon translateMarker moveAlong setCenterOffset addGroundOverlay updateGroundOverlay ' +
    'removeGroundOverlay addArc removeArc openMapApp addMarkers removeMarkers initMarkerCluster on')
    .split(' ').map(name => ['MapContext.' + name, []])),
  'choosePoi.object.success': [], 'choosePoi.object.fail': [], 'choosePoi.object.complete': [],
  'choosePoi.success.type': ['1', '2'], 'choosePoi.success.city': [], 'choosePoi.success.name': [],
  'choosePoi.success.address': [], 'choosePoi.success.latitude': [], 'choosePoi.success.longitude': [],
  'getLocation.object.type': ['wgs84', 'gcj02'],
  'getFuzzyLocation.object.type': ['wgs84', 'gcj02'],
  'sendSms.object.phoneNumber': [],
  'sendSms.object.content': [],
  'startLocationUpdate.object.type': ['wgs84', 'gcj02'],
  'request.object.method': ['GET', 'POST', 'HEAD', 'OPTIONS', 'PUT', 'DELETE', 'PATCH'],
  'request.object.responseType': ['text', 'arraybuffer'],
  'request.object.dataType': ['json'],
  'request.object.enableChunked': [],
  'request.object.timeout': [],
  'uploadFile.object.timeout': [],
  'downloadFile.object.timeout': [],
  'previewImage.object.current': [],
  'showToast.object.mask': [],
  'showToast.object.image': [],
  'showLoading.object.mask': [],
  'showToast.object.icon': ['success', 'loading', 'error', 'none'],
  'hideLoading.object.noConflict': [],
  'hideToast.object.noConflict': [],
  'scanCode.object.onlyFromCamera': [],
  'scanCode.object.scanType': ['barCode', 'qrCode', 'datamatrix', 'pdf417'],
  'button.form-type': ['submit', 'reset'],
  'button.type': ['primary', 'default', 'warn'],
  'button.size': ['default', 'mini'],
  'button.disabled': [],
  'button.loading': [],
  'button.plain': [],
  'form.bindsubmit': [],
  'form.bindreset': [],
  'pageScrollTo.object.selector': [],
  'pageScrollTo.object.offsetTop': [],
  'page-meta.scroll-top': [],
  'page-meta.scroll-duration': [],
  'page-meta.bindscroll': [],
  'page-meta.bindresize': [],
  'page-meta.bindscrolldone': [],
  'scroll-view.scroll-into-view': [],
  'scroll-view.scroll-top': [], 'scroll-view.scroll-left': [],
  'input.bindinput': [], 'input.bindconfirm': [], 'label.for': [],
  'slider.block-size': [], 'swiper.duration': [],
  'text.space': ['ensp', 'emsp', 'nbsp'], 'text.decode': [],
  'map.bindmarkertap': [], 'map.bindcallouttap': [], 'map.bindpoitap': [], 'map.binderror': [], 'map.bindtap': [],
  'chooseMedia.object.count': [], 'chooseMedia.object.sizeType': ['original', 'compressed'],
  'chooseMedia.success.tempFiles.thumbTempFilePath': [], 'chooseVideo.object.compressed': [],
  'getAppBaseInfo.success.fontSizeSetting': [], 'getAppBaseInfo.success.fontSizeScaleFactor': [],
  'getSystemInfo.success.fontSizeSetting': [], 'getSystemInfoSync.success.fontSizeSetting': [],
  'view.hover-class': []
}

export function supportsOption (schema: string): boolean {
  if (/^force-press-gesture-handler(?:\.|$)/.test(schema) &&
      !(Platform.constants as { forceTouchAvailable?: boolean } | undefined)?.forceTouchAvailable) return false
  if (tags.has(schema) || Object.prototype.hasOwnProperty.call(fields, schema)) return true
  const dot = schema.lastIndexOf('.')
  return dot > 0 && fields[schema.slice(0, dot)]?.includes?.(schema.slice(dot + 1)) === true
}
