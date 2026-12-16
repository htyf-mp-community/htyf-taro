import '@tarojs/taro'

declare module '@tarojs/taro' {
  interface TaroStatic {
    createWorker(scriptPath: string, options?: { useExperimentalWorker?: boolean }): Worker
    preDownloadSubpackage(options: {
      packageType: 'workers'
      success?(result: { errMsg: string }): void
      fail?(result: { errMsg: string }): void
      complete?(result: { errMsg: string }): void
    }): PreDownloadSubpackageTask
  }
  interface PreDownloadSubpackageTask {
    onProgressUpdate(listener: (event: {
      progress: number
      totalBytesWritten: number
      totalBytesExpectedToWrite: number
    }) => void): void
  }
}
