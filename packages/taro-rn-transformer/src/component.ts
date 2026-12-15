import * as path from 'node:path'

import { globalAny, TransformPage } from './types/index'
import { transformLinaria } from './utils'

export default function componentLoader ({ sourceCode, filename, projectRoot, sourceDir, entryName = 'app' }: TransformPage) {
  const filePath = path.resolve(projectRoot, filename)

  // 文件
  const extName = path.basename(filename).split('.')[0]
  const entry = path.resolve(projectRoot, sourceDir, entryName)
  let result = sourceCode
  // 入口文件不加入全局样式 commonStyle
  if (path.join(path.dirname(filePath), extName) !== entry) {
    const commonStyle = globalAny?.__taroCommonStyle || []
    if (commonStyle && commonStyle.length > 0) {
      const code: string[] = []
      // @ts-ignore
      commonStyle.forEach((item) => {
        const relativePath = path.relative(path.dirname(filePath), item.path).replace(/\\/g, '/')
        const realPath = relativePath.startsWith('.') ? relativePath : `./${relativePath}`
        // A local binding from app.tsx may shadow a page's own styles import.
        code.push(`import '${realPath}'`)
      })
      result = code.join(';\n') + ';' + sourceCode
    }
  }

  // linaria transform
  let linaria
  try {
    linaria = require('@wyw-in-js/transform')
  } catch (e) {} // eslint-disable-line no-empty

  if (linaria) {
    let transformResult
    try {
      transformResult = transformLinaria({
        sourcePath: filePath,
        sourceCode: result
      })
    } catch (e) {
      console.error(e)
    }

    // linaria 转换的代码
    if (transformResult && transformResult.code) {
      result = transformResult.code
    }
  }

  return result
}
