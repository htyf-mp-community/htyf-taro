const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')

module.exports = async function checkPlatform(folder, load, { externalExamples, examplesFor }) {
  const names = Object.keys(externalExamples)
  const enabled = new Set()
  const calls = []
  const taro = {
    canIUse: name => enabled.has(name),
    getEnv: () => 'HTYF',
    getDeviceInfo: () => ({ model: 'test', benchmarkLevel: -1 })
  }
  for (const name of names) {
    assert(examplesFor(name).includes(name + '('))
    taro[name] = (...args) => {
      calls.push(name)
      if (name === 'isVKSupport') return args[0] === 'v2'
      if (name === 'createVKSession') return { destroy: () => calls.push('destroy') }
      if (name === 'getDeviceBenchmarkInfo') {
        args[0].success({ benchmarkLevel: 3 })
        args[0].complete()
        return
      }
      if (name === 'checkIsSupportSoterAuthentication' || name === 'checkIsSoterEnrolledInDevice') {
        if (name.includes('Enrolled')) assert.equal(args[0].checkAuthMode, 'fingerPrint')
        args[0].fail({ errMsg: name + ':fail not supported' })
        args[0].complete()
        return Promise.resolve({ ignored: true })
      }
      throw Error('Unexpected call to ' + name)
    }
  }
  const imports = { '@tarojs/taro': { default: taro }, '../../../platform/screen': { environment: { platform: 'ios', renderer: 'React Native' } } }
  const file = name => path.join(folder, 'platform', name + '.htyf.ts')
  const host = load(file('host'), imports)
  assert.deepEqual(Object.keys(host.platformMethods).sort(), names.sort())
  assert.equal(host.renderer().renderer, 'React Native')
  assert.equal(host.checkVision().available, false)
  assert.equal(host.benchmark().rated, false)
  assert.equal(host.resolveMethod('constructor'), undefined)
  for (const name of names) {
    if (externalExamples[name][2] !== '宿主回调') continue
    if (['createVKSession', 'getXrFrameSystem'].includes(name)) assert.throws(() => host.probeHost(name), /:fail/)
    else await assert.rejects(host.probeHost(name), /fail · .+:fail .+\ncomplete$/)
  }
  assert.deepEqual(calls, ['checkIsSoterEnrolledInDevice', 'checkIsSupportSoterAuthentication'])
  for (const name of names) enabled.add(name)
  assert.deepEqual(host.checkVision(), { source: 'Taro', v1: false, v2: true })
  assert.deepEqual(await host.benchmark(), { success: { benchmarkLevel: 3 }, complete: true })
  host.probeHost('createVKSession')
  assert.deepEqual(calls.slice(-2), ['createVKSession', 'destroy'])

  const dir = path.join(folder, 'platform')
  const entries = names.filter(name => externalExamples[name][2] === 'SDK 实测')
  assert.equal(entries.length, 11)
  const examples = ['SdkExamples.htyf.tsx', 'samples.htyf.ts'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  for (const name of entries) assert(examples.includes('Taro.' + name + '('), name + ' needs a real Taro call')
  assert(!/react-native-webview|expo-file-system|onnxruntime|jsfeat|mediabunny|injectJavaScript/i.test(examples))
  const clip = require('./lab/prepare-clip.cjs')()
  assert.equal(Buffer.from(clip, 'base64').toString('ascii', 4, 8), 'ftyp')
  console.log('PASS: 22 platform bindings, 11 direct Taro calls, callback order and MP4 fixture')
}
