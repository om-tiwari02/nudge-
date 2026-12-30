import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'

process.env.DB_FILE = ':memory:'
process.env.NUDGE_MODE = 'demo'
const {
  active,
  setCell,
  presence,
  ageDate,
  discover,
  get,
  run,
  dayStart,
  refreshLeft,
  stories,
  storyImage,
  DAY,
} = await import('../store.mjs')
const port = 20000 + Math.floor(Math.random() * 20000)
const origin = 'http://127.0.0.1:' + port
let server
before(async () => {
  server = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Test server failed to start')
    }),
  ])
})
after(() => server?.kill())
function client() {
  let cookie = ''
  const request = async (action, fields = {}, status = 200) => {
    const res = await fetch(origin + '/api', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
    })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    const payload = await res.json()
    assert.equal(res.status, status, action + ': ' + (payload.error || res.status))
    return payload
  }
  request.asset = async (path) => (await fetch(origin + path, { headers: { cookie } })).status
  request.events = async () => {
    const res = await fetch(origin + '/events', {
      headers: { cookie },
      signal: AbortSignal.timeout(5000),
    })
    const reader = res.body.getReader()
    await reader.read()
    return async () => {
      const update = await reader.read()
      await reader.cancel()
      return new TextDecoder().decode(update.value)
    }
  }
  return request
}
const photo = 'data:image/webp;base64,' + readFileSync('public/p3.webp').toString('base64')
const adult = { dob: '1999-02-20', adult: true, consent: true }
const coords = { lat: 18.5205, lng: 73.8565, minutes: 15 }
async function account(username) {
  const call = client(),
    email = username + '@example.com'
  const otp = await call('otp', { email })
  await call('login', { email, code: otp.preview })
  const { challenge } = await call('challenge', adult)
  const { me } = await call('profile', {
    username,
    name: 'Test Member',
    bio: 'Hello',
    photo,
    ...adult,
    nonce: challenge.nonce,
  })
  return { call, me }
}
test('DOB, consent, OTP lifetime controls and incomplete profile access', async () => {
  assert.throws(() => ageDate('2024-04-31'))
  const call = client(),
    email = 'new@example.com'
  const { preview } = await call('otp', { email })
  assert.match(preview, /^\d{6}$/)
  await call('otp', { email }, 400)
  await call('login', { email, code: '000000' }, 400)
  assert.ok((await call('login', { email, code: preview })).setup)
  await call('visible', coords, 400)
  await call('challenge', { ...adult, dob: '2020-01-01' }, 400)
  await call('challenge', { ...adult, consent: false }, 400)
  await call('profile', { ...adult, photo, username: 'Alice', name: 'Alice', bio: '' }, 400)
  await call('delete')
  await call('login', { email, code: preview }, 400)
})
test('coarse cells expire, refuse impossible movement and respect ghost lock', () => {
  const u = { id: 'test' }
  setCell(u, { ...coords, lat: 18.520432 })
  assert.equal(active('test').lat, 18.5205)
  assert.throws(() => setCell(u, { ...coords, lat: 21 }))
  assert.equal(active('test'), undefined)
  assert.throws(() => setCell({ ...u, ghost: true }, coords))
  setCell(u, coords)
  presence.get('test').until = Date.now() - 1
  assert.equal(active('test'), undefined)
  assert.equal(presence.size, 0)
})
test('guest batches, minimal disclosure, one request per pair, reject, report, cooldown and settings', async () => {
  const call = client()
  const home = await call('demo')
  assert.equal(home.me.until, 0)
  assert.equal(home.nearby.length, 5)
  assert.deepEqual(Object.keys(home.nearby[0]).sort(), ['avatar', 'id', 'username'])
  assert.equal(home.incoming.length, 2)
  const target = home.nearby[0].id
  await call('request', { target, body: 'x'.repeat(141) }, 400)
  assert.equal((await call('request', { target, body: 'hello' })).remaining, 9)
  await call('request', { target, body: 'hello' }, 400)
  const batch = await call('refresh')
  assert.equal(batch.nearby.length, 5)
  assert.ok(batch.nearby.every((p) => !home.nearby.some((q) => q.id === p.id)))
  await call('refresh', {}, 400)
  await call('reject', { target: home.incoming[0].id })
  await call('accept', { target: home.incoming[0].id }, 400)
  const blocked = await call('report', { target: home.incoming[1].id, reason: 'Test reason' })
  assert.equal(blocked.blocked.length, 1)
  const settings = await call('settings', { duration: 60, theme: 'dark', ghost: true })
  assert.equal(settings.me.theme, 'dark')
  await call('visible', coords, 400)
  await call('delete')
})
test('profile opens only from current discovery or a received request, with no private fields', async () => {
  const call = client()
  const { nearby, incoming } = await call('demo')
  for (const p of [...nearby, ...incoming]) {
    const preview = await call('preview', { target: p.id })
    assert.equal(preview.avatar, p.avatar)
    assert.equal(preview.username, p.username)
    assert.ok(preview.bio)
    for (const key of ['name', 'posts', 'email', 'dob', 'last', 'location', 'embedding'])
      assert.ok(!(key in preview))
  }
  await call('preview', { target: 'sample-6' }, 403)
  await call('refresh')
  await call('preview', { target: nearby[0].id }, 403)
  await call('reject', { target: incoming[0].id })
  await call('preview', { target: incoming[0].id }, 403)
  await call('block', { target: incoming[1].id })
  await call('preview', { target: incoming[1].id }, 403)
})
test('private posts, chat authorization, unread, real two-account connection, block and deletion', async () => {
  const { call: a, me: alice } = await account('alice')
  const { call: b, me: bob } = await account('bob')
  await a('profile', { username: 'BOB', name: 'New name', bio: '' }, 400)
  await a('profile', { username: 'alice', name: 'New name', bio: '' })
  await a('profile', { username: 'alice', name: 'Another name', bio: '' }, 400)
  const post = (await a('post', { body: 'For friends', image: photo })).me.posts[0]
  const story = (await a('story', { body: 'Friends only story', image: photo })).me.stories[0]
  await a('story', { body: '  ' }, 400)
  await a('story', { body: 'x'.repeat(281) }, 400)
  assert.equal(await b.asset('/story/' + story.id), 403)
  await b('friend', { target: alice.id }, 403)
  assert.equal(await b.asset('/image/' + post.id), 403)
  await b('chat', { target: alice.id }, 403)
  await b('message', { target: alice.id, body: 'hello' }, 403)
  await a('visible', coords)
  await b('visible', coords)
  for (const call of [a, b]) {
    await call('refresh')
  }
  assert.equal((await a('init')).nearby[0].id, bob.id)
  assert.equal(await a.asset(bob.avatar), 200)
  assert.equal((await a('preview', { target: bob.id })).bio, bob.bio)
  await a('request', { target: bob.id, body: 'bitch' })
  await a('preview', { target: bob.id }, 403)
  assert.equal((await b('preview', { target: alice.id })).bio, '')
  await b('request', { target: alice.id, body: 'second' }, 400)
  assert.equal((await b('init')).incoming[0].flagged, 1)
  assert.doesNotMatch(JSON.stringify(await b('init')), /Friends only story/)
  assert.equal(await b.asset('/story/' + story.id), 403)
  await b('accept', { target: alice.id })
  await a('hide')
  await b('hide')
  assert.equal((await b('friend', { target: alice.id })).posts[0].id, post.id)
  assert.equal(await b.asset('/image/' + post.id), 200)
  assert.equal(await b.asset('/story/' + story.id), 200)
  assert.equal((await b('init')).friends[0].stories[0].body, 'Friends only story')
  await b('removeStory', { story: story.id }, 403)
  const update = await b.events()
  const added = await a('story', { body: 'Another story' })
  assert.match(await update(), /data: update/)
  assert.equal(added.me.stories.length, 2)
  assert.equal(added.me.posts.length, 1)
  await a('removeStory', { story: added.me.stories[1].id })
  assert.equal((await b('init')).friends[0].stories.length, 1)
  const next = await b.events()
  await a('message', { target: bob.id, body: 'hello' })
  assert.match(await next(), /data: update/)
  assert.equal((await b('init')).friends[0].unread, 1)
  assert.equal((await b('chat', { target: alice.id })).messages.at(-1).body, 'hello')
  assert.equal((await b('init')).friends[0].unread, 0)
  await b('block', { target: alice.id })
  assert.equal(await b.asset('/story/' + story.id), 403)
  assert.doesNotMatch(JSON.stringify(await b('init')), /Friends only story/)
  await a('preview', { target: bob.id }, 403)
  await b('preview', { target: alice.id }, 403)
  assert.equal(await b.asset('/image/' + post.id), 403)
  assert.equal(await a.asset(bob.avatar), 403)
  await a('chat', { target: bob.id }, 403)
  await b('unblock', { target: alice.id })
  await b('request', { target: alice.id, body: 'hello again' }, 400)
  await a('delete')
  assert.equal((await a('init')).welcome, true)
  assert.equal(await b.asset('/image/' + post.id), 403)
  await b('delete')
})
test('story text and media expire at 24 hours even before database cleanup', () => {
  run("INSERT INTO users(id,email,username) VALUES('writer','writer','writer')")
  run(
    "INSERT INTO stories VALUES('moment','writer','temporary',?,?)",
    Buffer.from('photo'),
    Date.now() - DAY + 60000,
  )
  assert.equal(stories('writer').length, 1)
  assert.ok(storyImage('writer', 'moment'))
  run("UPDATE stories SET stamp=? WHERE id='moment'", Date.now() - DAY)
  assert.deepEqual(stories('writer'), [])
  assert.throws(() => storyImage('writer', 'moment'), /unavailable/)
  run("DELETE FROM users WHERE id='writer'")
  assert.equal(get("SELECT id FROM stories WHERE id='moment'"), undefined)
})
test('three distinct reports suspend the reported member and remove visibility', async () => {
  const victim = await account('reported')
  await victim.call('visible', coords)
  for (let i = 0; i < 3; i++) {
    const reporter = await account('reporter' + i)
    await reporter.call('visible', coords)
    const s = await reporter.call('refresh')
    assert.ok(s.nearby.some((x) => x.id === victim.me.id))
    await reporter.call('report', { target: victim.me.id, reason: 'Test incident' })
    await reporter.call('hide')
  }
  assert.ok((await victim.call('init')).banned)
  await victim.call('visible', coords, 401)
  await victim.call('delete')
})
test('acceptance opens chat in ghost mode and unfriend revokes access', async () => {
  const a = client(),
    h = await a('demo'),
    target = h.incoming[0].id
  const accepted = await a('accept', { target })
  assert.ok(accepted.friends.some((p) => p.id === target))
  assert.ok((await a('friend', { target })).posts.length)
  await a('message', { target, body: 'test message' })
  assert.equal((await a('chat', { target })).messages.at(-1).body, 'test message')
  await a('unfriend', { target })
  await a('chat', { target }, 403)
})
test('24 hour exclusion expires and daily refresh limit resets at midnight IST', () => {
  run("INSERT INTO users(id,email,username,kind) VALUES('test','test','test','guest')")
  const read = () => get("SELECT * FROM users WHERE id='test'")
  const batch = discover(read())
  assert.equal(discover(read(), true).nearby.length, 5)
  run("UPDATE users SET refreshed=?,refreshes=10 WHERE id='test'", Date.now() - 31000)
  assert.throws(() => discover(read(), true))
  run("UPDATE users SET refreshed=? WHERE id='test'", dayStart() - 1)
  assert.equal(refreshLeft(read()), 10)
  run("UPDATE seen SET stamp=0 WHERE viewer='test'")
  assert.deepEqual(discover(read(), true).nearby, batch.nearby)
})
