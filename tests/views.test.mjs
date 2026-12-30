import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { transformSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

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
function render(component, data) {
  return renderToStaticMarkup(
    React.createElement(
      AppContext.Provider,
      { value: { data, now: Date.now() } },
      React.createElement(component),
    ),
  )
}
test('Nearby renders a hidden profile, five cards, two requests and no private bio', () => {
  const html = render(Dashboard, {
    demo: true,
    me: { id: 'me', duration: 30, until: 0, avatar: '/p14.webp', guest: true },
    friends: [],
    incoming: [{}, {}],
    nearby: Array.from({ length: 5 }, (_, id) => ({
      id,
      avatar: '/p' + id + '.webp',
      username: 'person' + id,
      bio: 'secret',
    })),
    cooldown: 0,
    refreshes: 10,
    remaining: 10,
  })
  assert.match(html, /You’re invisible/)
  assert.match(html, /Ghost mode/)
  assert.equal(html.match(/Send nudge/g).length, 5)
  assert.doesNotMatch(html, /secret/)
})
test('login and initial setup show the right controls', () => {
  assert.match(render(Account, { demo: true }), /Continue with email/)
  assert.match(render(Account, { demo: true, setup: true }), /Date of birth/)
  assert.doesNotMatch(render(Account, { demo: false }), /Explore the demo/)
})
