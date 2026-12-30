import { test } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import renderer from 'react-test-renderer'
import { Dashboard, AppContext } from './components.mjs'
test('profile links open the correct bio, photo zoom, requests, friend posts and chat', async (t) => {
  const { act, create } = renderer
  const p = { id: 'a', username: 'ananya', avatar: '/p0.webp' }
  const incoming = {
    id: 'b',
    username: 'noor',
    avatar: '/p10.webp',
    intro: 'Nice to meet you!',
    created: Date.now(),
  }
  const friend = { id: 'c', username: 'neil', avatar: '/p13.webp', name: 'Neil', bio: 'Cyclist' }
  const data = {
    me: { id: 'me', duration: 30, until: 0, avatar: '/p14.webp', guest: true, posts: [] },
    nearby: [p],
    incoming: [incoming],
    friends: [
      friend,
      {
        id: 'z',
        username: 'aashi',
        name: 'Aashi',
        avatar: '/p12.webp',
        stories: [
          { id: 'expired', stamp: Date.now() - 86400001, body: 'Old story' },
          { id: 'first', stamp: Date.now() - 1000, body: 'First story' },
          { id: 'second', stamp: Date.now(), body: 'Second story' },
        ],
      },
    ],
    remaining: 10,
    cooldown: 0,
    refreshes: 10,
    now: Date.now(),
  }
  const value = { data, now: Date.now(), fail() {}, sync() {} }
  const globals = {
    document: { addEventListener() {}, removeEventListener() {} },
    window: { scrollY: 10, scrollTo() {} },
    requestAnimationFrame: (f) => f(),
  }
  const restore = []
  for (const [key, val] of Object.entries(globals)) {
    const prior = globalThis[key]
    globalThis[key] = val
    restore.push(() => {
      if (prior === undefined) delete globalThis[key]
      else globalThis[key] = prior
    })
  }
  t.after(() => restore.forEach((f) => f()))
  t.mock.method(globalThis, 'fetch', async (_, opts) => {
    const { action, target } = JSON.parse(opts.body)
    const result =
      action === 'chat'
        ? { messages: [{ id: 1, sender: 'me', body: 'Hi Neil', stamp: 0 }] }
        : action === 'friend'
          ? { posts: [{ id: 'post', body: 'Friends only post', stamp: 0 }] }
          : { bio: target === 'a' ? 'Always sketching' : 'Reading mysteries' }
    return { ok: true, json: async () => result }
  })
  let app
  await act(async () => {
    app = create(React.createElement(AppContext.Provider, { value }, React.createElement(Dashboard)), {
      createNodeMock: () => ({ showModal() {}, close() {} }),
    })
  })
  const click = async (label) =>
    act(async () =>
      app.root
        .findAllByType('button')
        .find((b) => b.props['aria-label'] === label || b.children.includes(label))
        .props.onClick(),
    )
  const text = () => JSON.stringify(app.toJSON())
  await click('View @ananya profile')
  assert.match(text(), /Always sketching/)
  assert.match(text(), /Private posts/)
  assert.doesNotMatch(text(), /Friends only post/)
  await click('Enlarge @ananya profile photo')
  assert.equal(app.root.findByProps({ className: 'expandedPhoto' }).props.src, p.avatar)
  await click('Close')
  await click('Send nudge')
  assert.match(text(), /Your message/)
  await click('Close')
  await click('Back')
  assert.doesNotMatch(text(), /storyStrip|Profile shortcuts|First story/)
  await click('Requests')
  await click('View @noor profile')
  assert.match(text(), /Reading mysteries/)
  assert.match(text(), /Accept/)
  await click('Friends')
  assert.match(text(), /View story by @aashi/)
  assert.doesNotMatch(text(), /View story by @neil|Old story|View your story/)
  await click('View story by @aashi')
  assert.match(text(), /First story/)
  await click('Pause story')
  await click('Next')
  assert.match(text(), /Second story/)
  await click('Done')
  await click('Add story')
  assert.match(text(), /Share story/)
  await click('Close')
  await act(async () =>
    app.update(
      React.createElement(
        AppContext.Provider,
        { value: { ...value, now: value.now + 86400001 } },
        React.createElement(Dashboard),
      ),
    ),
  )
  assert.doesNotMatch(text(), /storyStrip/)
  assert.match(text(), /Add story/)
  await click('View Neil')
  assert.match(text(), /Friends only post/)
  await click('Message')
  assert.match(text(), /Hi Neil/)
  await act(async () => app.unmount())
})
