import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { resolvePathFromAlias } from '../src/utils'

it('shares an overlay manager inside a mini-program while keeping project roots and explicit aliases separate', () => {
  const name = 'react-native-root-siblings'
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'taro-siblings-'))
  const install = (folder: string, pkg: string) => {
    const dir = join(folder, 'node_modules', pkg)
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'index.js')
    writeFileSync(file, 'module.exports = {}')
    return file
  }
  try {
    const a = join(root, 'a'), b = join(root, 'b')
    const entry = install(a, name)
    install(b, '@htyf-mp/taro-runtime-rn')
    const nested = install(join(b, 'node_modules', '@htyf-mp/taro-runtime-rn'), name)
    expect(resolvePathFromAlias(name, {} as any, a)).toBe(entry)
    expect(resolvePathFromAlias(name, {} as any, b)).toBe(nested)
    expect(resolvePathFromAlias(name, { alias: { [name]: nested } } as any, a)).toBe(nested)
    expect(resolvePathFromAlias(name + '/other', {} as any, a)).toBe(name + '/other')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
