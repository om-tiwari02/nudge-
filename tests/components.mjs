import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { transformSync } from 'esbuild'
const require = createRequire(import.meta.url)
require.extensions['.jsx'] = (module, path) => {
  const result = transformSync(readFileSync(path, 'utf8'), {
    loader: 'jsx',
    format: 'cjs',
    jsx: 'automatic',
  })
  module._compile(result.code, path)
}
const { Dashboard } = require('../src/dashboard.jsx')
const { Account } = require('../src/account.jsx')
const { AppContext } = require('../src/ui.jsx')

export { Dashboard, Account, AppContext }
