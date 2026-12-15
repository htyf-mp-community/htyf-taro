import * as unsupported from '../unsupportedApi'

// Lists are generated from the public exports by the package's build script.
const available = new Set<string>([...require('../../../apiList'), ...require('../../../libList')])
for (const name of Object.keys(unsupported)) available.delete(name)

export function canIUse (schema: string): boolean {
  return available.has(schema)
}
