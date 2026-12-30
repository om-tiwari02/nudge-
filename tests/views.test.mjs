import { test } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Dashboard, Account, AppContext } from './components.mjs'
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
    incoming: [
      { id: 'a', username: 'noor', avatar: '/p10.webp' },
      { id: 'b', username: 'rohan', avatar: '/p11.webp' },
    ],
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
  assert.equal(html.match(/aria-label="View @person\d profile"/g).length, 5)
  assert.doesNotMatch(html, /Profile shortcuts|profileStrip|storyStrip|Add story/)
  assert.doesNotMatch(html, /secret/)
})
test('login and initial setup show the right controls', () => {
  assert.match(render(Account, { demo: true }), /Continue with email/)
  assert.match(render(Account, { demo: true, setup: true }), /Date of birth/)
  assert.doesNotMatch(render(Account, { demo: false }), /Explore the demo/)
})
