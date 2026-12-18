const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const QRCode = require('qrcode');
const AdmZip = require('adm-zip');

// Load the actual packaging module without running the interactive Taro entrypoint.
const sourcePath = path.resolve(__dirname, '../src/htyf-build.ts');
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText;
const buildModule = new Module(sourcePath, module);
buildModule.filename = sourcePath;
buildModule.paths = module.paths;
buildModule._compile(compiled, sourcePath);
const { mpBuildShell, getAppExposesOptions } = buildModule.exports;

test('packaging generates a share QR from final config and refreshes it on rebuild', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-taro-share-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'dist'));
  fs.writeFileSync(path.join(root, 'dist/index.bundle'), 'test bundle');
  const logs = [];
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
  let previousQr;
  for (const version of ['1.0.0', '1.1.0']) {
    const platformZip = version === '1.1.0';
    fs.writeFileSync(path.join(root, 'htyf.config.json'), JSON.stringify({
      name: '分享测试', appid: 'share-test', assetsHost: 'https://example.com/apps/test/', platformZip,
      ...(platformZip ? {envVersion: 'trial', extConfig: {shop: {id: 'demo'}}} : {}),
    }));
    logs.length = 0;
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version }));
    const { APP_EXPOSES_OPTIONS } = await getAppExposesOptions(root);
    assert.equal(APP_EXPOSES_OPTIONS.appid, 'share-test');
    assert.equal(APP_EXPOSES_OPTIONS.version, version);
    const { filename, name, exposes } = APP_EXPOSES_OPTIONS;
    assert.equal(filename, 'share-test_v' + version.replaceAll('.', '_') + '.bundle');
    assert.equal(exposes['./App'], '@htyf-mp/taro-rn-supporter/entry-file.js');
    fs.writeFileSync(path.join(root, 'dist', filename), 'remote');
    fs.writeFileSync(path.join(root, 'dist', filename + '.map'), 'private');
    fs.writeFileSync(path.join(root, 'dist/manifest.json'), JSON.stringify({ packages: {} }));
    fs.writeFileSync(path.join(root, 'dist/mf-manifest.json'), JSON.stringify({
      name, metaData: { globalName: name, remoteEntry: { name: filename } }, exposes: [{ name: 'App' }],
    }));
    const zipPath = await mpBuildShell(root, 'build');
    const config = JSON.parse(fs.readFileSync(path.join(root, 'dist_htyf/app.json')));
    assert.equal(config.version, version);
    assert.equal(config.envVersion, platformZip ? 'trial' : 'release');
    assert.deepEqual(config.extConfig, platformZip ? {shop: {id: 'demo'}} : undefined);
    const shareUrl = logs.find(line => line.startsWith('分享链接: ')).slice('分享链接: '.length);
    assert.equal(new URL(shareUrl).origin, 'https://mp.dagouzhi.com');
    assert.equal(new URL(shareUrl).pathname, '/share');
    assert.deepEqual(JSON.parse(new URL(shareUrl).searchParams.get('data')), config);
    const qr = fs.readFileSync(path.join(root, 'dist_htyf/qrcode.png'));
    assert.deepEqual(qr, await QRCode.toBuffer(shareUrl, { scale: 6, margin: 4 }));
    if (previousQr) assert.notDeepEqual(qr, previousQr);
    previousQr = qr;
    assert.ok(logs.findIndex(line => line.startsWith('分享二维码已生成:')) >
      logs.findIndex(line => line.startsWith('压缩包已创建:')));
    const archive = new AdmZip(zipPath);
    assert.deepEqual(JSON.parse(archive.readAsText('app.json')), config);
    assert.equal(config.zipUrl, platformZip ? 'https://example.com/apps/test/dist.[PLATFORM].dgz' : 'https://example.com/apps/test/dist.dgz');
    assert.equal(archive.readAsText(filename), 'remote');
    assert.equal(archive.getEntry(filename + '.map'), null);
    assert.equal(archive.getEntry('qrcode.png'), null);
  }
});

test('refuses an empty, native, stale or incomplete remote without replacing the previous package', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf build '));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const input = path.join(root, 'current');
  fs.mkdirSync(input);
  fs.mkdirSync(path.join(root, 'dist_htyf'));
  const oldPackage = path.join(root, 'dist_htyf/dist.dgz');
  fs.writeFileSync(oldPackage, 'previous');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '1.2.3' }));
  const configPath = path.join(root, 'htyf.config.json');
  const config = { name: '测试', appid: 'demo', assetsHost: 'https://example.com' };
  fs.writeFileSync(configPath, JSON.stringify(config));
  const build = () => mpBuildShell(root, 'build', input);
  await assert.rejects(build, /demo_v1_2_3.bundle/);
  fs.writeFileSync(path.join(input, 'index.bundle'), 'native');
  fs.writeFileSync(path.join(input, 'demo_v1_2_2.bundle'), 'stale');
  const { APP_EXPOSES_OPTIONS: { filename, name, manifest, outputPath } } = await getAppExposesOptions(root, input);
  assert.equal(outputPath, input);
  fs.writeFileSync(path.join(input, filename), '');
  await assert.rejects(build, /demo_v1_2_3.bundle/);
  fs.writeFileSync(path.join(input, filename), 'remote');
  await assert.rejects(build, /manifest.json/);
  fs.writeFileSync(manifest, '{}');
  await assert.rejects(build, /packages/);
  fs.writeFileSync(manifest, '{"packages":{}}');
  await assert.rejects(build, /mf-manifest.json/);
  const mf = { name, metaData: { globalName: name, remoteEntry: { name: filename } }, exposes: [] };
  fs.writeFileSync(path.join(input, 'mf-manifest.json'), JSON.stringify(mf));
  await assert.rejects(build, /App 导出/);
  mf.exposes.push({ name: './App', assets: { js: { async: ['page.chunk.bundle'] } } });
  fs.writeFileSync(path.join(input, 'mf-manifest.json'), JSON.stringify(mf));
  await assert.rejects(build, /page.chunk.bundle/);
  fs.writeFileSync(path.join(input, 'page.chunk.bundle'), 'page');
  fs.writeFileSync(path.join(input, filename), 'n.e("htyf-lazy-0123456789abcdef")');
  await assert.rejects(build, /htyf-lazy-0123456789abcdef.chunk.bundle/);
  fs.writeFileSync(configPath, JSON.stringify({ ...config, assetsHost: 'invalid' }));
  await assert.rejects(getAppExposesOptions(root), /assetsHost/);
  assert.equal(fs.readFileSync(oldPackage, 'utf8'), 'previous');
});

for (const loopback of [false, true]) {
  test('debug server, QR and configs use matching ' + (loopback ? 'loopback' : 'LAN') + ' URLs', async t => {
    const original = process.env.HTYF_DEBUG_LOOPBACK;
    t.after(() => {
      if (original === undefined) delete process.env.HTYF_DEBUG_LOOPBACK;
      else process.env.HTYF_DEBUG_LOOPBACK = original;
    });
    process.env.HTYF_DEBUG_LOOPBACK = loopback ? '1' : '0';
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-debug-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const host = loopback ? '127.0.0.1' : '192.0.2.3';
    const port = 8100;
    t.mock.method(require('systeminformation'), 'networkInterfaces', async () => [{ default: true, ip4: '192.0.2.3' }]);
    t.mock.method(require('portfinder'), 'getPortPromise', async () => port);
    t.mock.method(require('superstatic'), 'server', options => {
      assert.deepEqual(options, { port, hostname: host, cwd: path.join(root, 'dist_htyf') });
      return { listen(ready) { ready(); return new (require('node:events').EventEmitter)(); } };
    });
    t.mock.method(console, 'log', () => {});
    fs.writeFileSync(path.join(root, 'package.json'), '{"version":"1.0.0"}');
    fs.writeFileSync(path.join(root, 'htyf.config.json'), '{"name":"test","appid":"demo","platformZip":true}');
    const input = path.join(root, 'dist');
    fs.mkdirSync(input);
    const { APP_EXPOSES_OPTIONS: { filename, name, manifest } } = await getAppExposesOptions(root, input, true);
    fs.writeFileSync(path.join(input, filename), 'remote');
    fs.writeFileSync(manifest, '{"packages":{}}');
    fs.writeFileSync(path.join(input, 'mf-manifest.json'), JSON.stringify({
      name, metaData: { globalName: name, remoteEntry: { name: filename } }, exposes: [{ name: 'App' }],
    }));
    const archive = new AdmZip(await mpBuildShell(root, 'debug'));
    assert.equal(fs.existsSync(path.join(root, 'dist_htyf_releases')), false);
    const config = JSON.parse(fs.readFileSync(path.join(root, 'dist_htyf/app.json')));
    assert.deepEqual(JSON.parse(archive.readAsText('app.json')), config);
    assert.equal(config.appUrlConfig, 'http://' + host + ':' + port + '/app.json');
    assert.equal(config.zipUrl, 'http://' + host + ':' + port + '/dist.dgz');
    const share = 'https://mp.dagouzhi.com/share?data=' + encodeURIComponent(JSON.stringify(config));
    assert.deepEqual(fs.readFileSync(path.join(root, 'dist_htyf/qrcode.png')), await QRCode.toBuffer(share, { scale: 6, margin: 4 }));
  });
}

test('direct releases preserve the other platform, roll back failed updates and respect CLI ownership', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf platforms-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});
  const input = path.join(root, 'dist');
  fs.mkdirSync(input);
  fs.writeFileSync(path.join(root, 'package.json'), '{"version":"1.0.0"}');
  fs.writeFileSync(path.join(root, 'htyf.config.json'), '{"name":"test","appid":"test","assetsHost":"https://example.org"}');
  const { APP_EXPOSES_OPTIONS: { filename, name, manifest } } = await getAppExposesOptions(root, input);
  fs.writeFileSync(manifest, '{"packages":{}}');
  fs.writeFileSync(path.join(input, 'mf-manifest.json'), JSON.stringify({
    name, metaData: { globalName: name, remoteEntry: { name: filename } }, exposes: [{ name: 'App' }],
  }));
  const release = path.join(root, 'dist_htyf_releases');
  const latest = path.join(root, 'dist_htyf');
  const files = ['app.json', 'manifest.json', 'dist.dgz', 'qrcode.png'];
  const snapshot = dir => files.map(file => fs.readFileSync(path.join(dir, file)));
  const build = (platform, data) => {
    fs.writeFileSync(path.join(input, filename), data);
    return mpBuildShell(root, 'build', input, platform);
  };
  await assert.rejects(build('../other', 'bad'), /无效发布平台/);
  const ios = path.join(release, 'ios');
  const android = path.join(release, 'android');
  assert.equal(await build('ios', 'ios'), path.join(ios, 'dist.dgz'));
  const first = snapshot(ios);
  assert.deepEqual(first, snapshot(latest));
  await build('android', 'android');
  const second = snapshot(android);
  assert.deepEqual(snapshot(ios), first);
  assert.deepEqual(second, snapshot(latest));
  assert.equal(new AdmZip(second[2]).readAsText(filename), 'android');
  const rename = fs.renameSync;
  const mock = t.mock.method(fs, 'renameSync', (src, dest) => {
    if (dest === latest && path.basename(src).startsWith('.htyf-output-')) throw new Error('failed commit');
    return rename(src, dest);
  });
  await assert.rejects(build('ios', 'new'), /failed commit/);
  mock.mock.restore();
  assert.deepEqual(snapshot(ios), first);
  assert.deepEqual(snapshot(latest), second);
  fs.writeFileSync(path.join(ios, 'keep.txt'), 'keep');
  await build('ios', 'new');
  assert.equal(fs.readFileSync(path.join(ios, 'keep.txt'), 'utf8'), 'keep');
  assert.equal(new AdmZip(snapshot(ios)[2]).readAsText(filename), 'new');
  assert.deepEqual(snapshot(android), second);
  const old = process.env.HTYF_CLI_ARCHIVE;
  try {
    process.env.HTYF_CLI_ARCHIVE = 'android';
    fs.mkdirSync(path.join(release, '.building'));
    assert.equal(await build('android', 'cli'), path.join(latest, 'dist.dgz'));
    assert.deepEqual(snapshot(android), second);
  } finally {
    if (old === undefined) delete process.env.HTYF_CLI_ARCHIVE;
    else process.env.HTYF_CLI_ARCHIVE = old;
  }
});
