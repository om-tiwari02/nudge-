import { build, context } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, resolve } from 'node:path'
mkdirSync('dist', { recursive: true })
copyFileSync(
  'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'dist/dm.woff2',
)
// Node resolves dependencies without requiring directory listing access above the project.
const local = {
  name: 'project',
  setup(ctx) {
    ctx.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === 'url-token') return { path: args.path, external: true }
      const req = createRequire(args.importer || import.meta.url)
      const path =
        args.kind === 'entry-point'
          ? resolve(args.path)
          : args.path === 'lucide-react'
            ? req.resolve('lucide-react/dist/esm/lucide-react.js')
            : req.resolve(
                args.path.startsWith('.') && !extname(args.path) && args.importer.endsWith('.jsx')
                  ? args.path + '.jsx'
                  : args.path,
              )
      return { path, namespace: 'project' }
    })
    ctx.onLoad({ filter: /.*/, namespace: 'project' }, ({ path }) => ({
      contents: readFileSync(path),
      loader: extname(path).slice(1),
      watchFiles: [path],
    }))
  },
}
const options = {
  entryPoints: ['src/app.jsx'],
  plugins: [local],
  bundle: true,
  outfile: 'dist/app.js',
  jsx: 'automatic',
  minify: true,
  legalComments: 'eof',
}
if (process.argv.includes('--dev')) {
  const ctx = await context(options)
  await ctx.rebuild()
  await ctx.watch()
} else await build(options)
