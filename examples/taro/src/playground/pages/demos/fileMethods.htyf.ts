import Taro from '@tarojs/taro'

// The HTYF manager returns promises in addition to Taro's callback signatures.
type Manager = Taro.FileSystemManager
type AsyncMethod<K extends keyof Manager> = Parameters<Manager[K]>[0]
type Result<T> = T extends { success?: (result: infer R) => void } ? R : never
type NativeManager = {
  [K in keyof Manager]: K extends `${string}Sync` ? Manager[K] :
    (options: AsyncMethod<K>) => Promise<Result<AsyncMethod<K>>>
} & Pick<typeof Taro, 'getSavedFileInfo' | 'openDocument'>

export function manager() {
  return Taro.getFileSystemManager() as unknown as NativeManager
}

let serial = 0
const nextPath = () => 'wxfile://tmp/demo-' + Date.now() + '-' + (++serial)
const sample = 'Hello'
const suffix = ' HTYF'

export function directorySync() {
  const fs = manager()
  const dir = nextPath()
  const file = dir + '/hello.txt'
  const copy = dir + '/copy.txt'
  const renamed = dir + '/renamed.txt'
  fs.mkdirSync(dir)
  try {
    fs.writeFileSync(file, sample, 'utf8')
    fs.appendFileSync(file, suffix, 'utf8')
    fs.accessSync(file)
    fs.copyFileSync(file, copy)
    fs.renameSync(copy, renamed)
    const names = fs.readdirSync(dir)
    const text = fs.readFileSync(renamed, 'utf8')
    fs.truncateSync({ filePath: renamed, length: sample.length })
    const size = fs.statSync(renamed).size
    fs.unlinkSync(renamed)
    fs.unlinkSync(file)
    return { names, text, size }
  } finally {
    fs.rmdirSync(dir, true)
  }
}

export async function directoryAsync() {
  const fs = manager()
  const dirPath = nextPath()
  const filePath = dirPath + '/hello.txt'
  const copy = dirPath + '/copy.txt'
  const renamed = dirPath + '/renamed.txt'
  await fs.mkdir({ dirPath })
  try {
    await fs.writeFile({ filePath, data: sample, encoding: 'utf8' })
    await fs.appendFile({ filePath, data: suffix, encoding: 'utf8' })
    await fs.access({ path: filePath })
    await fs.copyFile({ srcPath: filePath, destPath: copy })
    await fs.rename({ oldPath: copy, newPath: renamed })
    const { files: names } = await fs.readdir({ dirPath })
    const { data: text } = await fs.readFile({ filePath: renamed, encoding: 'utf8' })
    await fs.truncate({ filePath: renamed, length: sample.length })
    const { stats } = await fs.stat({ path: renamed })
    await fs.unlink({ filePath: renamed })
    await fs.unlink({ filePath })
    return { names, text, size: stats.size }
  } finally {
    await fs.rmdir({ dirPath, recursive: true })
  }
}

export function descriptorSync() {
  const fs = manager()
  const filePath = nextPath() + '.txt'
  const fd = fs.openSync({ filePath, flag: 'wx+' })
  try {
    const { bytesWritten } = fs.writeSync({ fd, data: sample + suffix })
    fs.ftruncateSync({ fd, length: sample.length })
    const size = fs.fstatSync({ fd }).size
    const { bytesRead, arrayBuffer } = fs.readSync({ fd, arrayBuffer: new ArrayBuffer(size), position: 0 })
    return { bytesWritten, bytesRead, bytes: Array.from(new Uint8Array(arrayBuffer)) }
  } finally {
    try { fs.closeSync({ fd }) } finally { fs.unlinkSync(filePath) }
  }
}

export async function descriptorAsync() {
  const fs = manager()
  const filePath = nextPath() + '.txt'
  const { fd } = await fs.open({ filePath, flag: 'wx+' })
  try {
    const { bytesWritten } = await fs.write({ fd, data: sample + suffix })
    await fs.ftruncate({ fd, length: sample.length })
    const size = (await fs.fstat({ fd })).stats.size
    const { bytesRead, arrayBuffer } = await fs.read({ fd, arrayBuffer: new ArrayBuffer(size), position: 0 })
    return { bytesWritten, bytesRead, bytes: Array.from(new Uint8Array(arrayBuffer)) }
  } finally {
    try { await fs.close({ fd }) } finally { await fs.unlink({ filePath }) }
  }
}

export async function savedExample(sync: boolean) {
  const fs = manager()
  const tempFilePath = nextPath() + '.txt'
  fs.writeFileSync(tempFilePath, sample, 'utf8')
  let filePath = ''
  try {
    filePath = sync ? fs.saveFileSync(tempFilePath) : (await fs.saveFile({ tempFilePath })).savedFilePath
    const { digest } = await fs.getFileInfo({ filePath })
    const { size } = await fs.getSavedFileInfo({ filePath })
    const { fileList } = await fs.getSavedFileList({})
    return { size, digest, listed: fileList.some(item => item.filePath === filePath) }
  } finally {
    if (filePath) await fs.removeSavedFile({ filePath })
    else fs.unlinkSync(tempFilePath)
  }
}
